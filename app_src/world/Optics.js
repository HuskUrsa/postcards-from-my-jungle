import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
const vertexShader =
  "varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}";
function screenQuad(fragmentShader, values = {}) {
  return new FullScreenQuad(
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader,
      fragmentShader,
      uniforms: Object.fromEntries(
        Object.entries(values).map(([k, value]) => [k, { value }]),
      ),
    }),
  );
}
export class Optics {
  constructor(renderer) {
    this.r = renderer;
    this.room = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthTexture: new T.DepthTexture(1, 1),
    });
    const target = () =>
      new T.WebGLRenderTarget(1, 1, {
        type: T.HalfFloatType,
        depthBuffer: false,
      });
    this.composite = target();
    this.halo = target();
    this.display = target();
    this.copy = screenQuad(
      `
      uniform sampler2D frame,zbuf;uniform mat4 inverseP,camWorld;uniform vec3 lamp,aim;varying vec2 uv0;
      void main(){
        vec4 v=inverseP*vec4(uv0*2.-1.,texture2D(zbuf,uv0).r*2.-1.,1.);
        vec3 d=(camWorld*vec4(v.xyz/v.w,0.)).xyz,eye=camWorld[3].xyz;
        float len=min(length(d),12.),beam=0.;vec3 ray=normalize(d);
        for(int i=0;i<12;i++){
          vec3 p=eye+ray*((float(i)+.5)*len/12.),l=p-lamp;
          float cone=smoothstep(.928,.995,dot(normalize(l),aim));
          beam+=cone*exp(-.45*length(l))*smoothstep(.2,1.3,length(l))*len/12.;
        }
        vec3 c=texture2D(frame,uv0).rgb+beam*vec3(.010,.0088,.0073);
        gl_FragColor=vec4(c,1.);
      }`,
      {
        frame: this.room.texture,
        zbuf: this.room.depthTexture,
        inverseP: new T.Matrix4(),
        camWorld: new T.Matrix4(),
        lamp: new T.Vector3(),
        aim: new T.Vector3(),
      },
    );
    this.film = screenQuad(
      `
      varying vec2 uv0;uniform sampler2D frame;uniform vec2 px;uniform float halation;
      vec3 bright(vec2 uv){return max(texture2D(frame,uv).rgb-1.2,0.);}
      void main(){vec2 d=uv0-.5;float edge=smoothstep(.38,.72,length(d));
        vec2 uv=uv0+edge*.43*px*vec2(sin(uv0.y*39.+sin(uv0.x*18.)),cos(uv0.x*31.));
        vec3 color=texture2D(frame,uv).rgb,core=vec3(0.),shoulder=vec3(0.);
        for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 v=vec2(cos(a),sin(a))*px;core+=bright(uv+2.*v);shoulder+=bright(uv+7.*v);}
        gl_FragColor=vec4((color+halation*(.07*core+vec3(.035,.010,.004)*shoulder)/8.)*(1.-.115*edge),1.);
      }`,
      { frame: this.composite.texture, px: new T.Vector2(), halation: 1 },
    );
    this.output = new OutputPass();
    this.grain = screenQuad(
      `
      varying vec2 uv0;uniform sampler2D frame;uniform float seed;
      void main(){vec3 c=texture2D(frame,uv0).rgb;float mid=dot(c,vec3(.299,.587,.114));
      float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+seed,vec2(.06711056,.00583715))))-.5;
      gl_FragColor=vec4(c+n*.00951*4.*mid*(1.-mid),1.);}`,
      { frame: this.display.texture, seed: 0 },
    );
  }
  resize(w, h) {
    for (const t of [this.room, this.composite, this.halo, this.display])
      t.setSize(w, h);
    this.film.material.uniforms.px.value.set(1 / w, 1 / h);
  }
  draw(scene, volumes, camera, t, lamp, aim) {
    const u = this.copy.material.uniforms;
    u.inverseP.value = camera.projectionMatrixInverse;
    u.camWorld.value = camera.matrixWorld;
    u.lamp.value = lamp;
    u.aim.value = aim;
    const r = this.r;
    r.setRenderTarget(this.room);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(this.composite);
    this.copy.render(r);
    r.render(volumes, camera);
    r.setRenderTarget(this.halo);
    this.film.render(r);
    this.output.render(r, this.display, this.halo);
    r.setRenderTarget(null);
    this.grain.material.uniforms.seed.value = t % 256;
    this.grain.render(r);
  }
  dispose() {
    for (const t of [
      this.room,
      this.composite,
      this.halo,
      this.display,
      this.output,
    ])
      t.dispose();
    for (const q of [this.copy, this.grain, this.film]) {
      q.material.dispose();
      q.dispose();
    }
  }
}

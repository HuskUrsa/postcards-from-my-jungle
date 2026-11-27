import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

export function standingWater(surface, roughness) {
  const reflection = new Reflector(new T.PlaneGeometry(10, 26), {
    textureWidth: 640,
    textureHeight: 480,
    multisample: 0,
    clipBias: 0.002,
    shader: {
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        stone: { value: null },
        heightMap: { value: null },
        time: { value: 0 },
      },
      vertexShader: `varying vec4 projected;varying vec3 world;uniform mat4 textureMatrix;
        void main(){projected=textureMatrix*vec4(position,1.);world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader: `
        uniform sampler2D tDiffuse,stone,heightMap;uniform float time;varying vec3 world;varying vec4 projected;
        void main(){
          if(world.z < -7. && abs(world.x)>1.75)discard;
          vec2 p=world.xz;
          float bed=texture2D(heightMap,p*.14).r*.53+texture2D(stone,p*.081).r*.47;
          float pool=smoothstep(.27,.43,bed);
          if(pool<.06)discard;
          vec2 ripple=vec2(sin(p.y*33.+time*.61+cos(p.x*8.)),cos(p.x*17.+time*.48+sin(p.y*4.)))*.00065;
          vec3 mirror=texture2D(tDiffuse,projected.xy/projected.w+ripple).rgb;
          float grazing=1.-max(normalize(cameraPosition-world).y,0.);
          gl_FragColor=vec4(mirror*vec3(.76,.81,.76)+vec3(.002,.003,.003),pool*(.27+.63*pow(grazing,2.8)));
        }`,
    },
  });
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.set(0, 0.009, -5);
  reflection.material.transparent = true;
  reflection.material.depthWrite = false;
  reflection.material.uniforms.stone.value = surface;
  reflection.material.uniforms.heightMap.value = roughness;
  const update = reflection.onBeforeRender.bind(reflection);
  let last = -Infinity;
  reflection.onBeforeRender = (r, scene, camera, ...rest) => {
    const now = performance.now();
    reflection.material.uniforms.time.value = now * 0.001;
    if (now - last < 140) return;
    last = now;
    update(r, scene, camera, ...rest);
  };
  return reflection;
}

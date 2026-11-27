import * as T from "three";

// Read the upper-left sample of every exact repeated texel block.
export async function loadPlates(plates) {
  const data = new Uint8Array(plates.length * 64 * 64 * 4);
  await Promise.all(
    plates.map(async (plate, index) => {
      const image = new Image();
      image.src = "./" + plate.image;
      await image.decode();
      const c = document.createElement("canvas");
      c.width = image.width;
      c.height = image.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
      for (let y = 0; y < 64; y++)
        for (let x = 0; x < 64; x++) {
          const src =
            4 *
            (Math.floor((y * c.height) / 64) * c.width +
              Math.floor((x * c.width) / 64));
          data.set(
            pixels.subarray(src, src + 4),
            4 * ((index * 64 + 63 - y) * 64 + x),
          );
        }
    }),
  );
  const t = new T.DataArrayTexture(data, 64, 64, plates.length);
  t.colorSpace = T.SRGBColorSpace;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export function ashMaterial(index, center, radius, common) {
  return new T.ShaderMaterial({
    uniforms: {
      ...common,
      layer: { value: index },
      center: { value: center },
      radius: { value: radius },
      steps: { value: 16 },
      presence: { value: 1 },
    },
    glslVersion: T.GLSL3,
    transparent: true,
    side: T.BackSide,
    depthTest: false,
    depthWrite: false,
    premultipliedAlpha: true,
    vertexShader: `
      out vec3 world;
      void main(){world=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}
    `,
    fragmentShader: `
      precision highp sampler2DArray;
      uniform sampler2DArray plates;
      uniform sampler2D sceneDepth;
      uniform vec2 viewport;
      uniform float layer,radius,time,densityMod,presence;
      uniform vec3 center;
      uniform int steps;
      in vec3 world;
      out vec4 radiance;
      float hash(vec3 p){p=fract(p*.31831+vec3(.17,.29,.43));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float noise3(vec3 p){
        vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),f.x),f.y),f.z);
      }
      void main(){
        vec3 rd=normalize(world-cameraPosition),ro=(cameraPosition-center)/radius;
        float b=dot(rd,ro), h=b*b-dot(ro,ro)+1.3924;
        if(h<=0.)discard;
        float nearT=max(0.,-b-sqrt(h)),farT=-b+sqrt(h);
        float dep=texture(sceneDepth,gl_FragCoord.xy/viewport).r;
        float eyeZ=.04*65./(65.-dep*(65.-.04));
        farT=min(farT,eyeZ/(-((viewMatrix*vec4(rd,0.)).z)*radius));
        if(farT<=nearT)discard;
        float ds=(farT-nearT)/float(steps);
        vec4 accum=vec4(0.);
        for(int i=0;i<40;i++){
          if(i>=steps || accum.a>.986)break;
          vec3 p=ro+rd*(nearT+(float(i)+.5)*ds);float r=length(p);
          vec3 q=p*4.1+vec3(layer*.71,time*.045,layer*.23);
          float cloud=.68*noise3(q)+.32*noise3(q*2.17);
          vec2 uv=.5+(p.xy+vec2(.12*p.z*p.z,.07*p.z)+.11*(cloud-.5))*.52;
          vec3 ink=texture(plates,vec3(clamp(uv,.008,.992),layer)).rgb;
          float lum=dot(ink,vec3(.299,.587,.114));
          float socket=clamp((lum-.046)*1.42,0.,1.);
          float core=exp(-10.7*pow(p.z-.085*sin(p.y*4.)-.17*sqrt(lum),2.));
          float edge=1.-smoothstep(.61,1.165,r);
          float curl=cloud+.20*noise3(q*4.08);
          float thread=pow(max(0.,1.-abs(curl-.59)*12.),4.);
          float shell=smoothstep(.4,.88,r)*pow(max(0.,1.-abs(r-.82-.27*(curl-.6))*12.),2.);
          float density=(core*(.20+6.2*sqrt(socket))+(thread*.72+.37*shell)*(1.-.5*core))*edge*densityMod*presence;
          float a=1.-exp(-density*ds);
          float facing=.38+.62*clamp(dot(normalize(p+vec3(.04)),normalize(vec3(-.65,.74,.61)))*.5+.5,0.,1.);
          vec3 albedo=pow(max(ink-vec3(.018),vec3(0.)),vec3(1.27));
          vec3 ash=vec3(.17,.12,.112)*(thread+.28*shell)*(.38+curl);
          vec3 emission=(albedo*.67*core+ash)*facing;
          accum+=vec4(emission*a,a)*(1.-accum.a);
        }
        radiance=accum;
      }`,
  });
}

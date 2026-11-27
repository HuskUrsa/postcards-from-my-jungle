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
      attention: { value: 0 },
      face: {
        value:
          index === 14
            ? new T.Vector3(0.57, 0, 0.82).normalize()
            : new T.Vector3(0, 0, 1),
      },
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
      uniform float layer,radius,time,densityMod,presence,attention;
      uniform vec3 center,face;
      uniform int steps;
      in vec3 world;
      out vec4 radiance;
      float hash(vec3 p){p=fract(p*.31831+vec3(.17,.29,.43));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float noise3(vec3 p){
        vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),f.x),f.y),f.z);
      }
      // Smooth joins let separate anatomical masses share a translucent skin.
      float joinMass(float a,float b,float k){
        float h=clamp(.5+.5*(b-a)/k,0.,1.);
        return mix(b,a,h)-k*h*(1.-h);
      }
      float lobe(vec3 p,vec3 origin,vec3 axes){return length((p-origin)/axes)-1.;}
      void main(){
        vec3 rd=normalize(world-cameraPosition),ro=(cameraPosition-center)/radius;
        float b=dot(rd,ro),h=b*b-dot(ro,ro)+1.3924;
        if(h<=0.)discard;
        float nearT=max(0.,-b-sqrt(h)),farT=-b+sqrt(h);
        float dep=texture(sceneDepth,gl_FragCoord.xy/viewport).r;
        float eyeZ=.04*65./(65.-dep*(65.-.04));
        farT=min(farT,eyeZ/(-((viewMatrix*vec4(rd,0.)).z)*radius));
        if(farT<=nearT)discard;
        vec3 across=vec3(face.z,0.,-face.x);
        vec3 lamp=normalize(vec3(-.58,.80,.39));
        float seed=fract(layer*.381966),slant=(seed-.5)*.30;
        float jawWidth=.23+.18*fract(layer*.71411);
        float ds=(farT-nearT)/float(steps);
        vec4 accum=vec4(0.);
        for(int i=0;i<48;i++){
          if(i>=steps || accum.a>.992)break;
          vec3 w=ro+rd*(nearT+(float(i)+.5)*ds);
          float rad=length(w);
          if(rad>1.13)continue;
          vec3 p=vec3(dot(w,across),w.y,dot(w,face));
          p.x+=slant*p.y;
          vec3 q=p*3.8+vec3(layer*.71,0.,layer*.23);
          float n=noise3(q),detail=noise3(q*2.67);
          vec3 warped=p+.085*vec3(detail-.5,n-.5,detail-n);
          // The entire cranium, muzzle and occiput occupy the volume. An off-axis
          // cavity travels into the near cheek and breaks through at the temple.
          float skull=lobe(warped,vec3(.01,.07,-.05),vec3(.67+.09*seed,.75,.67));
          vec3 jaw=warped-vec3(-.10,-.17,.43);
          jaw.y+=jaw.z*(.24+.2*seed);
          float muzzle=length(jaw/vec3(jawWidth,.28,.53)) - 1.;
          float spine=warped.z*.54+warped.x*.28;
          float crest=lobe(warped,vec3(-.04,.40,-.2),
                           vec3(.24+.09*n,.51,.56));
          float mass=joinMass(joinMass(skull,muzzle,.32),crest,.28);
          vec3 temple=vec3(abs(warped.x+.05),warped.y,warped.z);
          float socket=lobe(temple,vec3(.346,.14,.46),vec3(.17,.19,.31));
          mass=max(mass,-socket*.56);
          float folds=sin((p.y+spine)*30.+3.5*n)*.5+.5;
          mass+=.065*(detail-.5)+.065*folds*(1.-smoothstep(-.4,.18,p.z));
          // The dye follows a curved section through the negative. Dark dye
          // stains the body; it does not turn the dark parts into holes.
          vec2 uv=mix(p.xy,vec2(p.x+.36*p.z,p.y+.13*p.z),smoothstep(.44,.78,abs(p.x)));
          uv+=vec2(.115*p.z*p.z,.064*p.z)+(.055*(n-.5));
          vec3 ink=texture(plates,vec3(clamp(.5+.53*uv,.008,.992),layer)).rgb;
          float lum=dot(ink,vec3(.299,.587,.114));
          mass-=.10*sqrt(lum);
          float shell=exp(-6.*abs(mass))*(1.-smoothstep(.72,1.06,rad));
          float flesh=(1.-smoothstep(-.065,.095,mass));
          if(layer!=14.) { flesh=0.; shell=0.; }
          float gauze=exp(-13.*abs(rad-.86-.15*(n-.5)))*
                      (.24+.76*detail)*(1.-smoothstep(.88,1.13,rad));
          float filament=pow(max(0.,1.-abs(.69*n+.31*detail-.54)*12.),3.)*
                         smoothstep(.40,.79,rad)*(1.-smoothstep(.86,1.13,rad));
          float frontVeil=1.-.48*smoothstep(.30,.82,p.z)*smoothstep(.10,.54,n);
          float plume=(.23*gauze+.98*filament)*frontVeil;
          float density=(flesh*.12 + shell*.19 + plume)*densityMod*presence;
          float opacity=1.-exp(-density*ds);
          vec3 localNormal=normalize(vec3(p.x*1.24,p.y,p.z*.92)+.16*vec3(detail-.5,n-.5,detail-n));
          vec3 normal=across*localNormal.x+vec3(0.,localNormal.y,0.)+face*localNormal.z;
          float light=.26+.88*max(0.,dot(normal,lamp))+.14*max(0.,dot(normal,-rd));
          float rim=pow(1.-abs(dot(normal,-rd)),2.);
          vec3 tissue=(pow(ink,vec3(.74))*1.16+vec3(.048,.028,.025))*light;
          tissue+=vec3(.085,.036,.029)*folds*shell + vec3(.08,.054,.045)*rim;
          vec3 lint=vec3(.20,.15,.132)*(.55+n)+.12*sqrt(ink);
          vec3 color=mix(tissue,lint,plume/(plume+flesh*.12+shell*.19+1e-4));
          color+=attention*vec3(.88,.38,.15)*rim*(.2*shell+.65*plume);
          accum+=vec4(color*opacity,opacity)*(1.-accum.a);
        }
        radiance=accum;
      }`,
  });
}

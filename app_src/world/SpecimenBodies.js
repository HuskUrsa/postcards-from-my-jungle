import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const linear = Array.from(
  { length: 256 },
  (_, i) => new T.Color().setRGB(i / 255, 0, 0, T.SRGBColorSpace).r,
);
const gauss = (v, w) => Math.exp(-(v * v) / (w * w));
const smooth = T.MathUtils.smoothstep;

// Build the skin in specimen space. The original exposure stains the front;
// the flanks and occiput are a reconstruction with their own ridges and cuts.
export function specimenBodies(orbs, plates) {
  const pixels = plates.image.data;
  const geometries = orbs.map((orb, index) => {
    const face = orb.material.uniforms.face.value,
      r = orb.scale.x;
    const mesh = new T.IcosahedronGeometry(1, index === 14 ? 42 : 24);
    // Index the geodesic vertices so lighting runs continuously over the folds.
    const raw = mesh.getAttribute("position"),
      seen = new Map(),
      indices = [],
      vertices = [],
      colors = [],
      tissue = [];
    const seed = (index * 0.381966) % 1,
      offset = index * 64 * 64;
    function sample(u, v) {
      const fx = T.MathUtils.clamp(u, 0, 0.9999) * 63,
        fy = T.MathUtils.clamp(v, 0, 0.9999) * 63;
      const x = Math.floor(fx),
        y = Math.floor(fy),
        u1 = fx - x,
        v1 = fy - y;
      const i = 4 * (offset + y * 64 + x);
      return [0, 1, 2].map((c) => {
        const a =
          linear[pixels[i + c]] * (1 - u1) + linear[pixels[i + c + 4]] * u1;
        const b =
          linear[pixels[i + c + 256]] * (1 - u1) +
          linear[pixels[i + c + 260]] * u1;
        return a * (1 - v1) + b * v1;
      });
    }
    for (let k = 0; k < raw.count; k++) {
      const x = raw.getX(k),
        y = raw.getY(k),
        z = raw.getZ(k);
      const key =
        Math.round((x + 1) * 8191) +
        ":" +
        Math.round((y + 1) * 8191) +
        ":" +
        Math.round((z + 1) * 8191);
      if (seen.has(key)) {
        indices.push(seen.get(key));
        continue;
      }
      indices.push(vertices.length / 3);
      seen.set(key, vertices.length / 3);
      const front = smooth(z, -0.12, 0.73),
        rear = smooth(-z, 0.08, 0.88);
      const frontInk = sample(0.5 + 0.48 * x, 0.5 + 0.48 * y);
      const sideInk = sample(
        0.5 + 0.39 * z + 0.08 * Math.sin(y * 6 + seed),
        0.5 + 0.43 * y + 0.06 * x,
      );
      const [cr, cg, cb] = frontInk.map(
        (v, i) => front * v + (1 - front) * sideInk[i],
      );
      const luminance = 0.3 * cr + 0.59 * cg + 0.11 * cb;
      const skew = x + (seed - 0.5) * 0.28 * y;
      const folds = Math.sin(
        y * (24 + seed * 13) + z * 9 + 3.4 * Math.sin(x * 5 + z * 3 + seed),
      );
      // Folds end at pigment boundaries instead of forming continuous rings.
      const seam = Math.sin(10 * x + 8 * z + 2.8 * Math.sin(5 * y + seed * 6));
      const grain = Math.sin(26 * x + 17 * y) * Math.cos(23 * z - 29 * y);
      const ridge =
        (0.022 + 0.044 * rear) *
          folds *
          (0.32 + 0.68 * smooth(seam, -0.65, 0.53)) +
        0.016 * grain +
        0.019 * seam +
        0.021 * Math.sin(y * 19 + Math.sin(z * 12 + x * 8) * 1.5);
      const socket =
        gauss(Math.abs(skew) - (0.46 + seed * 0.1), 0.15) *
        gauss(y - 0.09, 0.16) *
        smooth(z, 0.25, 0.7);
      const jaw =
        gauss(skew + 0.08, 0.22 + seed * 0.1) * gauss(y + 0.25, 0.27) * front;
      const crown =
        gauss(skew + 0.15, 0.16) *
        gauss(z - 0.17, 0.25) *
        smooth(y, 0.35, 0.87);
      const spine = gauss(skew + 0.12 * Math.sin(y * 4), 0.18) * rear;
      const thickness = 0.84 + 0.28 * (seed - 0.5);
      // Deep-sea, thermal, and optical negatives vary in body proportions.
      const breadth = 0.8 + 0.19 * Math.sin(index * 1.421);
      const elongation = 0.9 + 0.18 * Math.cos(index * 1.41);
      const socketInk =
        gauss(skew - 0.15, 0.16) * gauss(y + 0.27, 0.14) * front;
      const size =
        0.62 +
        0.19 * Math.sqrt(luminance) +
        0.72 * ridge +
        0.11 * spine -
        0.48 * socket -
        0.14 * socketInk;
      const lx = x * size * breadth * (1 - 0.22 * jaw),
        ly = y * (size + 0.05) * elongation + 0.22 * crown - 0.14 * jaw;
      const lz =
        z * size * thickness + 0.33 * jaw + 0.06 * crown - 0.12 * spine;
      tissue.push(x, y, z, index);
      vertices.push(
        orb.position.x + r * (face.z * lx + face.x * lz),
        orb.position.y + r * ly,
        orb.position.z + r * (-face.x * lx + face.z * lz),
      );
      // Subsurface pigments darken at real cavities and interrupted sutures.
      const fissure = smooth(folds, -0.96, -0.35),
        pigment = (1 - 0.86 * socket) * (0.38 + 0.62 * fissure);
      const pallor = 0.014 + 0.025 * seed;
      colors.push(
        (pallor + cr * 0.4) * pigment,
        (pallor * 0.71 + cg * 0.38) * pigment,
        (pallor * 0.64 + cb * 0.37) * pigment,
      );
    }
    mesh.dispose();
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.setAttribute("tissuePosition", new T.Float32BufferAttribute(tissue, 4));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  });
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.89,
    metalness: 0.015,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.negatives = { value: plates };
    shader.vertexShader =
      "attribute vec4 tissuePosition;varying vec4 skinPoint;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n skinPoint=tissuePosition;",
      );
    shader.fragmentShader =
      `
      precision highp sampler2DArray;
      uniform sampler2DArray negatives;
      varying vec4 skinPoint;
      float grainHash(vec3 p){ p=fract(p*.31831+.17);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float tissueNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(grainHash(i),grainHash(i+vec3(1,0,0)),f.x),mix(grainHash(i+vec3(0,1,0)),grainHash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(grainHash(i+vec3(0,0,1)),grainHash(i+vec3(1,0,1)),f.x),mix(grainHash(i+vec3(0,1,1)),grainHash(i+1.),f.x),f.y),f.z);}
    ` +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `
      #include <color_fragment>
      vec3 bodyPoint=skinPoint.xyz;
      float plateId=skinPoint.w;
      float stainFront=smoothstep(-.12,.73,bodyPoint.z);
      vec2 faceUv=.5+bodyPoint.xy*.48;
      vec2 flankUv=vec2(.5+.39*bodyPoint.z+.08*sin(6.*bodyPoint.y+fract(plateId*.381966)),.5+.43*bodyPoint.y+.06*bodyPoint.x);
      vec3 dye=mix(texture(negatives,vec3(clamp(flankUv,.01,.99),plateId)).rgb,
                   texture(negatives,vec3(clamp(faceUv,.01,.99),plateId)).rgb,stainFront);
      float dyeLight=dot(dye,vec3(.2126,.7152,.0722));
      vec3 chroma=max(vec3(.0),mix(vec3(dyeLight),dye,1.75));
      diffuseColor.rgb*=.18+.76*sqrt(chroma);
      vec3 tissueCoord=bodyPoint+vec3(1.73*plateId,0.,0.);
      float fibre=tissueNoise(tissueCoord*vec3(17.,31.,21.));
      float pore=tissueNoise(tissueCoord*91.);
      float scar=1.-smoothstep(.015,.066,abs(.63*tissueNoise(tissueCoord*6.8)+.26*fibre+.11*pore-.45));
      diffuseColor.rgb*=mix(vec3(.34,.20,.16),vec3(.99,.93,.87),smoothstep(.16,.81,.7*fibre+.3*pore));
      diffuseColor.rgb*=1.-.55*scar;
    `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
      #include <normal_fragment_maps>
      vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);
      vec3 tx=cross(dpdy,normal),ty=cross(normal,dpdx);
      float determinant=dot(dpdx,tx);
      float grainHeight=.00065*pore+.00145*fibre-.0013*scar;
      normal=normalize(abs(determinant)*normal-sign(determinant)*(tx*dFdx(grainHeight)+ty*dFdy(grainHeight)));
    `,
        )
        .replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*.37;",
        )
        .replace(
          "vec3 outgoingLight = totalDiffuse",
          "totalSpecular*=.10;\n totalDiffuse=totalDiffuse/(1.+1.90*max(max(totalDiffuse.r,totalDiffuse.g),totalDiffuse.b));\n vec3 outgoingLight = totalDiffuse",
        );
  };
  const body = new T.Mesh(mergeGeometries(geometries), material);
  geometries.forEach((g) => g.dispose());
  body.castShadow = true;
  body.receiveShadow = true;
  return body;
}

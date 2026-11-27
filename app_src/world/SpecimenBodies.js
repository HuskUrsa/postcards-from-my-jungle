import * as T from "three";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const linear = Array.from(
  { length: 256 },
  (_, i) => new T.Color().setRGB(i / 255, 0, 0, T.SRGBColorSpace).r,
);
const gauss = (v, w) => Math.exp(-(v * v) / (w * w));
const smooth = T.MathUtils.smoothstep;

function percentile(values, fraction) {
  values.sort((a, b) => a - b);
  return values[Math.floor((values.length - 1) * fraction)];
}

// Model the plate's support relative to its own unexposed surround. Colour
// distance retains saturated strokes at low luminance, including violet and red.
function readExposure(pixels, index) {
  const offset = index * 64 * 64 * 4;
  const edges = [[], [], []];
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      if (Math.min(x, y, 63 - x, 63 - y) > 4) continue;
      const at = offset + 4 * (x + y * 64);
      for (let c = 0; c < 3; c++) edges[c].push(pixels[at + c]);
    }
  const background = edges.map((channel) => percentile(channel, 0.5));
  const distances = [],
    border = [],
    inner = [];
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const at = offset + 4 * (x + y * 64);
      const delta = Math.hypot(...background.map((v, c) => pixels[at + c] - v));
      distances.push(delta);
      if (Math.min(x, y, 63 - x, 63 - y) <= 4) border.push(delta);
      else inner.push(delta);
    }
  const floor = percentile(border, 0.7),
    high = Math.max(floor + 12, percentile(inner, 0.94));
  const support = new Float32Array(64 * 64);
  let centre = Infinity,
    origin = [0, 0],
    xx = 0,
    xy = 0,
    yy = 0;
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      // Remove isolated single-pixel defects while keeping a two-pixel filament.
      let blurred = 0,
        total = 0;
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const weight = (3 - Math.abs(i)) * (3 - Math.abs(j));
          blurred +=
            weight *
            distances[
              Math.min(63, Math.max(0, y + j)) * 64 +
                Math.min(63, Math.max(0, x + i))
            ];
          total += weight;
        }
      const signal = T.MathUtils.clamp(
        (blurred / total - floor) / (high - floor),
        0,
        1.4,
      );
      support[y * 64 + x] = signal;
      const sx = (x - 31.5) / 31.5,
        sy = (y - 31.5) / 31.5;
      const weight = Math.max(0, signal - 0.23);
      xx += weight * sx * sx;
      xy += weight * sx * sy;
      yy += weight * sy * sy;
      const score = sx * sx + sy * sy + Math.max(0, 0.76 - signal) ** 2;
      if (score < centre) {
        centre = score;
        origin = [sx, sy];
      }
    }
  // The principal direction of the exposed regions determines
  // how individual contours turn through depth around their nearest dense knot.
  const principal = 0.5 * Math.atan2(2 * xy, xx - yy);
  // The distance from exposed dye to surrounding emulsion sets the thickness
  // of its cast. Fine paired scratches become separated, round-section ribs.
  const widths = Float32Array.from(support, (v) => (v > 0.265 ? 4 : 0));
  const step = 2 / 63;
  for (const direction of [1, -1]) {
    for (let j = 1; j < 63; j++)
      for (let i = 1; i < 63; i++) {
        const x = direction > 0 ? i : 63 - i,
          y = direction > 0 ? j : 63 - j,
          at = y * 64 + x;
        widths[at] = Math.min(
          widths[at],
          widths[at - direction] + step,
          widths[at - 64 * direction] + step,
          widths[at - 65 * direction] + step * Math.SQRT2,
          widths[at - 63 * direction] + step * Math.SQRT2,
        );
      }
  }
  function read(x, y, depth = false) {
    const values = depth ? widths : support;
    const fx = T.MathUtils.clamp(x * 31.5 + 31.5, 0, 62.999),
      fy = T.MathUtils.clamp(y * 31.5 + 31.5, 0, 62.999);
    const at = Math.floor(fy) * 64 + Math.floor(fx),
      u = fx % 1,
      v = fy % 1;
    return (
      (values[at] * (1 - u) + values[at + 1] * u) * (1 - v) +
      (values[at + 64] * (1 - u) + values[at + 65] * u) * v
    );
  }
  return { origin, principal, read, offset };
}

function exposedBody(orb, index, pixels, cubes) {
  const plate = readExposure(pixels, index);
  const alongX = Math.cos(plate.principal),
    alongY = Math.sin(plate.principal);

  function coordinate(x, y, z) {
    // Lean separate bright structures through the sphere. Opposite strokes
    // overlap differently from the front and the flank; gaps stay open.
    const across = -x * alongY + y * alongX;
    const bend = 0.25 * z * Math.sin(3.4 * across + 0.8) + 0.12 * z * z;
    return [
      x * 1.07 + plate.origin[0] + alongX * bend,
      y * 1.07 + plate.origin[1] + alongY * bend,
    ];
  }
  cubes.reset();
  cubes.isolation = 0;
  const n = cubes.size;
  for (let k = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (2 * i) / n - 1,
          y = (2 * j) / n - 1,
          z = (2 * k) / n - 1;
        const [u, v] = coordinate(x, y, z),
          dye = plate.read(u, v);
        const ridge = x * alongX + y * alongY;
        const depth =
          0.22 * Math.sin(4.3 * ridge) + 0.1 * Math.sin(4 * v + 2 * u);
        const thickness = Math.min(
          0.68,
          0.07 + 0.92 * plate.read(u, v, true) + 0.055 * dye,
        );
        const field = dye - 0.265 - 0.7 * ((z - depth) / thickness) ** 2;
        // Leave a margin of air between the dense body and the ash envelope.
        cubes.field[i + n * (j + n * k)] = Math.min(
          field,
          (0.87 - Math.hypot(x, y, z)) * 7,
        );
      }
  cubes.update();
  const position = cubes.positionArray.slice(0, cubes.count * 3);
  const normal = cubes.normalArray.slice(0, cubes.count * 3);
  const colors = [],
    tissue = [];
  for (let k = 0; k < position.length; k += 3) {
    const x = position[k],
      y = position[k + 1],
      z = position[k + 2];
    const [u, v] = coordinate(x, y, z);
    const at =
      plate.offset +
      4 *
        (Math.round(T.MathUtils.clamp(31.5 * (v + 1), 0, 63)) * 64 +
          Math.round(T.MathUtils.clamp(31.5 * (u + 1), 0, 63)));
    const pigment = [
      linear[pixels[at]],
      linear[pixels[at + 1]],
      linear[pixels[at + 2]],
    ];
    // Copper and blue fractures keep visible colour when surrounded by the dark ward.
    colors.push(
      0.019 + 0.71 * pigment[0],
      0.013 + 0.71 * pigment[1],
      0.014 + 0.71 * pigment[2],
    );
    tissue.push(u / 0.96, v / 0.96, z, index);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("normal", new T.BufferAttribute(normal, 3));
  g.normalizeNormals();
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setAttribute("tissuePosition", new T.Float32BufferAttribute(tissue, 4));
  g.setIndex(Array.from({ length: cubes.count }, (_, i) => i));
  const face = orb.material.uniforms.face.value,
    r = orb.scale.x;
  return g
    .rotateY(Math.atan2(face.x, face.z))
    .scale(r, r, r)
    .translate(orb.position.x, orb.position.y, orb.position.z);
}

// Build the skin in specimen space. The original exposure stains the front;
// the flanks and occiput are a reconstruction with their own ridges and cuts.
export function specimenBodies(orbs, plates) {
  const pixels = plates.image.data;
  const cubes = new MarchingCubes(
    30,
    new T.MeshBasicMaterial(),
    false,
    false,
    12000,
  );
  const geometries = orbs.map((orb, index) => {
    if (index !== 14) return exposedBody(orb, index, pixels, cubes);
    const face = orb.material.uniforms.face.value,
      r = orb.scale.x;
    const mesh = new T.IcosahedronGeometry(1, 42);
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
      // Preserve the established proportions of the Eaka study.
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
  cubes.geometry.dispose();
  cubes.material.dispose();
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
      float stainFront=plateId==14. ? smoothstep(-.12,.73,bodyPoint.z) : 1.;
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

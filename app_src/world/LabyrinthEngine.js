import { standingWater } from "./StandingWater.js";
import { computeBoundsTree, acceleratedRaycast } from "three-mesh-bvh";
import * as T from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ZONE_3D, BASIN_META, HEX_ORDER } from "../data/ciphers.js";
import { WardCamera } from "./WardCamera.js";
import { ashMaterial, loadPlates } from "./AshVolume.js";
import { Optics } from "./Optics.js";
const V = (x, y, z) => new T.Vector3(x, y, z);
const well = (n) => V(ZONE_3D[n][0] * 0.39, 0.04, ZONE_3D[n][2] * 0.39);
const textures = [
  "plaster_stone_wall_02",
  "medieval_blocks_03",
  "rusty_metal_03",
  "cobblestone_floor_08",
];
const roomLights = [
  [4.35, 2.13, -0.1],
  [-4.35, 2.25, -4.6],
  [1.42, 2, -12],
  [-4.3, 2.15, 5],
];
const candles = [
  [-2, 1.15, -1.8],
  [1.4, 1.38, -3.5],
  [-3.5, 0.94, 3.5],
  [2.4, 0.88, 2.4],
  [0.9, 1.31, -10.9],
  [-1.3, 0.92, -16],
];
function tube(points, r, segments = 14) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(points),
    segments,
    r,
    5,
    false,
  );
}
function disposeTree(tree) {
  const objects = new Set();
  tree.traverse((o) => {
    if (o.geometry) objects.add(o.geometry);
    for (const m of [].concat(o.material || [])) {
      objects.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) objects.add(v);
    }
  });
  for (const o of objects) o.dispose();
}
// Capillary tide line, charcoal bloom in wet stone and patchy oxide in grazing light.
function weather(material, isFloor) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 surfaceWorld;\n" +
      shader.vertexShader.replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\n surfaceWorld=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
    shader.fragmentShader =
      `
      varying vec3 surfaceWorld;
      float h3(vec3 p){p=fract(p*.19);p+=dot(p,p.yzx+14.1);return fract((p.x+p.y)*p.z);}
      float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+1.),f.x),f.y),f.z);}
    ` +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
      vec3 wp=surfaceWorld;float detail=dot(diffuseColor.rgb,vec3(.3,.59,.11));
      float veins=ns(wp*vec3(4.,.47,4.))+ns(wp*11.)*.25;
      float damp=smoothstep(.32,.82,ns(wp*vec3(.94,.38,.94))+veins*.28);
      float tide=1.-smoothstep(.63,1.63,wp.y+veins*.65);
      diffuseColor.rgb*=mix(vec3(.76,.72,.61),vec3(.13,.17,.135),damp);
      diffuseColor.rgb=mix(diffuseColor.rgb,detail*vec3(.10,.25,.18),tide*smoothstep(.27,.58,veins)*${isFloor ? "0.22" : "0.83"});
      `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,${isFloor ? "0.072" : "0.22"},damp*${isFloor ? "1." : "0.60"});`,
        );
  };
  material.customProgramCacheKey = () => (isFloor ? "flooded" : "tide");
}
export class LabyrinthEngine {
  constructor(container, codex, sound, callbacks) {
    this.host = container;
    this.codex = codex;
    this.sound = sound;
    this.cb = callbacks;
    this.encountered = new Set();
    this.active = 14;
    this.scene = new T.Scene();
    this.volumes = new T.Scene();
    this.clock = 0;
    this.scene.background = new T.Color(0x110e0f);
    this.scene.fog = new T.FogExp2(0x302822, 0.045);
    this.camera = new T.PerspectiveCamera(62, 1, 0.04, 65);
    this.r = new T.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.r.toneMapping = T.AgXToneMapping;
    this.r.toneMappingExposure = 0.9;
    this.r.autoClear = false;
    this.r.domElement.setAttribute(
      "aria-label",
      "Flooded ward. Drag to look. WASD to walk.",
    );
    container.append(this.r.domElement);
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = T.PCFShadowMap;
    this.rig = new WardCamera(this.camera, this.r.domElement, (e) =>
      this.pick(e),
    );
    this.optics = new Optics(this.r);
    this.common = {
      sceneDepth: { value: this.optics.room.depthTexture },
      viewport: { value: new T.Vector2() },
      plates: { value: null },
      time: { value: 0 },
      densityMod: { value: 1 },
    };
    this.lamps = [];
    this.orbs = [];
    this.zoneLamps = [];
    this.ray = new T.Raycaster();
    this.ray.firstHitOnly = true;
    this.leader = document.createElement("button");
    this.leader.className = "specimen-pin";
    this.leader.hidden = true;
    container.append(this.leader);
    this.leader.onclick = () =>
      this.cb.onSelectDemon(this.highlight ?? this.active);
    this.r.domElement.onpointermove = (e) => {
      if (e.buttons || this.rig.locked) return;
      this.pointer = { clientX: e.clientX, clientY: e.clientY };
    };
    this.r.domElement.onpointerleave = () => {
      this.pointer = null;
      this.highlight = null;
    };
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
    this.buildLights();
    this.buildStencils();
    this.buildOrbs();
    this.ready = this.load();
    this.ready.catch((err) => {
      if (!this.closed) {
        container.dataset.error = err.message;
        console.error(err);
      }
    });
    this.r.setAnimationLoop((ms) => this.frame(ms));
  }
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    this.camera.aspect = w / h;
    this.camera.fov = w < 720 ? 68 : 60;
    this.camera.updateProjectionMatrix();
    this.r.setPixelRatio(Math.min(devicePixelRatio, 1.35));
    this.r.setSize(w, h);
    this.r.getDrawingBufferSize(this.common.viewport.value);
    this.optics.resize(
      this.common.viewport.value.x,
      this.common.viewport.value.y,
    );
  }
  makePoint(p, col, intensity, range) {
    const l = new T.PointLight(col, intensity, range, 2);
    l.position.set(...p);
    this.scene.add(l);
    return l;
  }
  buildLights() {
    this.scene.add(new T.HemisphereLight(0x98a5aa, 0x292c29, 0.105));
    for (const p of roomLights)
      this.lamps.push(this.makePoint(p, 0xffb67e, 9.5, 8.7));
    // Direct fill for the two nearest pairs of wax clusters. The rest contribute through the bake.
    for (const i of [0, 1, 4]) this.makePoint(candles[i], 0xffa762, 1.65, 4);
    this.makePoint([0.66, 0.65, -10.8], 0x9afbc1, 5.8, 3.8);
    this.pool = [
      this.makePoint([0, 0, 0], 0xbd8a9b, 0.85, 2.6),
      this.makePoint([0, 0, 0], 0x98a78c, 0.6, 2),
    ];
    this.torch = new T.SpotLight(0xffe3ca, 32, 14, 0.38, 0.72, 1.8);
    this.torch.castShadow = true;
    this.torch.shadow.mapSize.set(512, 512);
    this.torch.shadow.bias = -0.0006;
    this.scene.add(this.torch, this.torch.target);
    this.aim = V(0, 0, -1);
    const count = 390,
      pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996,
        z = ((i + 0.5) / count) * 4.9,
        r = (0.09 + z * 0.3) * Math.sqrt((i * 0.38197) % 1);
      pos.set([r * Math.cos(a), r * Math.sin(a), -z], i * 3);
    }
    const dust = new T.BufferGeometry();
    dust.setAttribute("position", new T.BufferAttribute(pos, 3));
    this.dust = new T.Points(
      dust,
      new T.PointsMaterial({
        color: 0xc8b8a0,
        size: 0.005,
        opacity: 0.17,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.dust.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <logdepthbuf_vertex>",
        "gl_PointSize=min(gl_PointSize,2.8);\n#include <logdepthbuf_vertex>",
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <alphamap_fragment>",
        "#include <alphamap_fragment>\ndiffuseColor.a*=1.-smoothstep(.07,.5,length(gl_PointCoord-.5));",
      );
    };
    this.scene.add(this.dust);
  }
  buildStencils() {
    const create = (p, r, col) => {
      const m = new T.Mesh(
        new T.RingGeometry(r * 0.8, r, 28),
        new T.MeshBasicMaterial({ color: col }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.copy(p);
      this.scene.add(m);
      return m;
    };
    for (let z = 0; z < 10; z++)
      this.zoneLamps.push(create(well(z), 0.132, 0x8d4324));
    const channel = (pts, color) => {
      const m = new T.Mesh(
        tube(pts, 0.016, 30),
        new T.MeshBasicMaterial({ color }),
      );
      this.scene.add(m);
      m.visible = false;
      return m;
    };
    this.hex = channel([...HEX_ORDER, HEX_ORDER[0]].map(well), 0xd48241);
    this.sink = channel(
      [well(5), well(5).lerp(well(4), 0.5), well(1)],
      0xff792a,
    );
    this.gate = channel([well(4), well(1)], 0xd47036);
  }
  buildOrbs() {
    const sphere = new T.SphereGeometry(1.18, 26, 16),
      cables = [];
    this.codex.plates.forEach((p, i) => {
      const a = well(p.zones[0]),
        b = well(p.zones[1]),
        theta = i * 2.39996;
      const pos = a.clone().lerp(b, 0.3 + 0.42 * ((i * 0.618) % 1));
      pos.x += 1.05 * Math.cos(theta);
      pos.z += 1.51 * Math.sin(theta);
      pos.y = 0.53 + 1.73 * ((i * 0.61803) % 1);
      // The near bay, deliberately left open for a single encounter.
      if (i !== 14 && pos.z > -0.4) {
        pos.x = (i % 2 ? 1 : -1) * (2.85 + 0.99 * ((i * 0.317) % 1));
      }
      if (i % 7 === 4) {
        pos.set(
          (i % 2 ? 1 : -1) * 1.12,
          1.34 + Math.sin(i) * 0.45,
          -8.6 - (i % 9),
        );
      }
      if (i === 14) pos.set(-1.55, 1.53, 0.92);
      const radius =
        i === 14
          ? 0.64
          : p.kind === "syzygy_apex"
            ? 0.41
            : 0.18 + 0.12 * ((i * 0.71) % 1);
      const obj = new T.Mesh(sphere, ashMaterial(i, pos, radius, this.common));
      obj.position.copy(pos);
      obj.scale.setScalar(radius);
      obj.userData.index = i;
      this.volumes.add(obj);
      this.orbs.push(obj);
      const end =
        i === 14
          ? a
          : i % 3 === 0
            ? a
            : V(
                T.MathUtils.clamp(pos.x + Math.cos(theta) * 0.9, -4.45, 4.45),
                i % 4 === 0 ? 2.4 : 0.04,
                pos.z - 0.35,
              );
      if (pos.z < -7) end.set(Math.sign(pos.x) * 1.59, 1.94, pos.z - 0.58);
      const mid = pos.clone().lerp(end, 0.5);
      mid.y = Math.max(0.08, mid.y - 0.5);
      cables.push(
        tube(
          [
            pos,
            end
              .clone()
              .lerp(pos, 0.83)
              .add(V(0.03, -0.19, 0.04)),
            mid,
            end,
          ],
          i === 14 ? 0.022 : 0.009,
        ),
      );
    });
    this.scene.add(
      new T.Mesh(
        mergeGeometries(cables),
        new T.MeshStandardMaterial({
          color: 0x322922,
          roughness: 0.38,
          metalness: 0.53,
        }),
      ),
    );
    cables.forEach((g) => g.dispose());
  }
  async load() {
    const tex = new T.TextureLoader();
    const read = (s) => tex.loadAsync("./textures/" + s);
    const draco = new DRACOLoader();
    const loader = new GLTFLoader().setDRACOLoader(draco);
    const [gl, environment, atlases, maps, plates, body, handset] =
      await Promise.all([
        loader.loadAsync("./models/ward.glb"),
        new HDRLoader().loadAsync("./textures/abandoned_tiled_room.hdr"),
        Promise.all(
          ["Atlas_ward", "Atlas_passage"].map((n) =>
            new EXRLoader().loadAsync("./textures/" + n + ".exr"),
          ),
        ),
        Promise.all(
          textures.map(async (n) =>
            Promise.all(
              ["Diffuse", "nor_gl", "Rough"].map((k) =>
                read(n + "-" + k + ".webp"),
              ),
            ),
          ),
        ),
        loadPlates(this.codex.plates),
        loader.loadAsync("./models/suspension.glb"),
        loader.loadAsync("./models/held-torch.glb"),
      ]);
    draco.dispose();
    body.scene.scale.setScalar(1.56);
    body.scene.rotation.y = -0.27;
    body.scene.position.set(-0.38, 0.31, -2.84);
    gl.scene.add(body.scene);
    if (this.closed) {
      disposeTree(handset.scene);
      disposeTree(gl.scene);
      [environment, ...atlases, ...maps.flat(), plates].forEach((t) =>
        t.dispose(),
      );
      return;
    }
    environment.mapping = T.EquirectangularReflectionMapping;
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.09;
    atlases.forEach((t) => {
      t.channel = 1;
      t.flipY = false;
      t.minFilter = t.magFilter = T.LinearFilter;
    });
    this.extraTextures = [environment, ...atlases, ...maps.flat(), plates];
    for (const row of maps) {
      row[0].colorSpace = T.SRGBColorSpace;
      for (const t of row) {
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.flipY = false;
        t.anisotropy = Math.min(6, this.r.capabilities.getMaxAnisotropy());
      }
    }
    gl.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (!o.geometry.boundsTree)
        computeBoundsTree.call(o.geometry, { maxLeafSize: 12 });
      o.raycast = acceleratedRaycast;
      const m = o.material,
        n = textures.findIndex((k) => m.name.startsWith(k));
      if (n !== -1) {
        [m.map, m.normalMap, m.roughnessMap] = maps[n];
        m.color.setRGB(0.39, 0.44, 0.41);
        m.normalScale.setScalar(n === 3 ? 0.32 : 0.57);
        m.roughness = n === 3 ? 0.77 : 0.84;
        if (o.geometry.attributes.uv1) {
          const passage =
            o.parent?.name === "Atlas_passage" ||
            o.name.startsWith("Atlas_passage");
          m.lightMap = atlases[passage ? 1 : 0];
        }
        m.lightMapIntensity = 0.48;
        weather(m, n === 3);
      }
      if (m.name === "Ash and tallow") {
        m.color.setRGB(0.21, 0.145, 0.119);
        m.roughness = 0.41;
      }
      if (m.name.startsWith("horned_infernal_duke")) {
        m.color.setRGB(0.105, 0.079, 0.064);
        m.metalness = 0.54;
        m.roughness = 0.4;
      }
      if (m.name.startsWith("male_ecorche")) {
        m.color.setRGB(0.48, 0.43, 0.39);
        m.roughness = 0.41;
      }
      if (m.name.includes("ornament") || m.name.includes("old_gate")) {
        m.color.setRGB(0.48, 0.36, 0.22);
        m.metalness = 0.3;
        m.roughness = 0.54;
      }
      if (m.name === "lambert1") {
        m.color.setRGB(0.48, 0.38, 0.32);
        weather(m, false);
      }
      if (
        m.name === "Sooted gilt" ||
        m.name === "Oiled wire" ||
        m.name === "Spent wax" ||
        m.name.startsWith("dungeon_cage")
      ) {
        if (!m.map) {
          m.map = maps[2][0];
          m.normalMap = maps[2][1];
          m.normalScale.setScalar(0.32);
        }
        if (m.name.startsWith("dungeon_cage")) {
          m.color.setRGB(0.17, 0.135, 0.107);
          m.metalness = 0.64;
          m.roughness = 0.43;
        }
      }
      if (m.name.includes("StPancras") || m.name.includes("st_pancras")) {
        m.color.setRGB(0.55, 0.6, 0.56);
        weather(m, false);
      }
      if (m.name === "Wick") m.emissiveIntensity = 5.5;
      if (o.name === "bulbs") {
        o.material = m.clone();
        this.bulbGlass = o.material;
      }
    });
    this.world = gl.scene;
    this.scene.add(gl.scene);
    // Capture the finished static room once for local reflections on standing water.
    const cube = new T.WebGLCubeRenderTarget(256, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    const probe = new T.CubeCamera(0.08, 44, cube);
    probe.position.set(0, 0.5, -1.3);
    this.torch.visible = this.dust.visible = false;
    probe.update(this.r, this.scene);
    this.torch.visible = this.dust.visible = true;
    this.water = standingWater(maps[3][0], maps[3][2]);
    this.scene.add(this.water);
    this.rig.blocked = (a, b) => {
      const diff = b.clone().sub(a),
        len = diff.length();
      if (len < 1e-6) return false;
      this.ray.set(a, diff.divideScalar(len));
      this.ray.far = len + 0.18;
      const hits = this.ray.intersectObject(this.world, true);
      this.ray.far = Infinity;
      return hits.length > 0;
    };
    this.handset = handset.scene;
    this.scene.add(this.handset);
    this.handset.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    this.probe = cube;
    gl.scene.traverse((o) => {
      if (o.isMesh && o.material.name.startsWith("cobblestone_floor")) {
        o.material.envMap = cube.texture;
        o.material.envMapIntensity = 1.7;
        o.material.needsUpdate = true;
      }
    });
    this.common.plates.value = plates;
    this.loaded = true;
    this.host.dataset.loaded = "true";
  }
  setView(name) {
    this.rig.view(name);
    this.active = name === "corridor" ? 4 : 14;
  }
  flyToOverview() {
    this.setView("overview");
  }
  setBasins(flag) {
    this.zoneLamps.forEach((o, z) =>
      o.material.color.set(flag ? BASIN_META[z].color : 0x8d4324),
    );
  }
  setHex(flag) {
    this.hex.visible = flag;
  }
  setAxsys(flag) {
    this.axsys = flag;
  }
  signal(kind) {
    this.signalKind = kind;
    this.signalStart = this.clock;
  }
  unlockKatak() {
    this.sink.visible = this.gate.visible = true;
  }
  focusDemon(i, { snap = false, glide = true } = {}) {
    this.active = i;
    this.encountered.add(i);
    const obj = this.orbs[i];
    this.rig.focus(obj.position, obj.scale.x, 0, snap || !glide);
  }
  pick(e) {
    if (this.rig.locked) return;
    const bounds = this.r.domElement.getBoundingClientRect();
    this.ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((e.clientY - bounds.top) / bounds.height) * 2,
      ),
      this.camera,
    );
    const idx = this.firstOrbOnRay();
    if (idx != null) this.cb.onSelectDemon(idx);
  }
  firstOrbOnRay() {
    const ray = this.ray.ray,
      hits = [];
    for (const o of this.orbs) {
      const radius = o.scale.x * 0.95,
        delta = o.position.clone().sub(ray.origin),
        along = delta.dot(ray.direction);
      if (along < 0) continue;
      const perp = delta.lengthSq() - along * along;
      if (perp < radius * radius)
        hits.push([
          along - Math.sqrt(radius * radius - perp),
          o.userData.index,
        ]);
    }
    if (!hits.length) return null;
    hits.sort((a, b) => a[0] - b[0]);
    this.ray.far = hits[0][0];
    const blocked =
      this.world && this.ray.intersectObject(this.world, true).length;
    this.ray.far = Infinity;
    return blocked ? null : hits[0][1];
  }
  updateLeader() {
    this.highlight = null;
    if (
      this.pointer &&
      !this.rig.drag &&
      !this.rig.locked &&
      !this.rig.reading
    ) {
      const bounds = this.r.domElement.getBoundingClientRect();
      this.ray.setFromCamera(
        new T.Vector2(
          ((this.pointer.clientX - bounds.left) / bounds.width) * 2 - 1,
          1 - ((this.pointer.clientY - bounds.top) / bounds.height) * 2,
        ),
        this.camera,
      );
      this.highlight = this.firstOrbOnRay();
    }
    const index = this.highlight ?? this.active;
    const o = this.orbs[index],
      p = o.position.clone(),
      ndc = p.clone().project(this.camera);
    let visible =
      !this.rig.reading &&
      !this.rig.locked &&
      ndc.z < 1 &&
      ndc.z > -1 &&
      Math.abs(ndc.x) < 0.88 &&
      Math.abs(ndc.y) < 0.81;
    if (visible) {
      const eye = this.camera.position;
      this.ray.set(eye, p.clone().sub(eye).normalize());
      this.ray.far = eye.distanceTo(p) - o.scale.x * 0.63;
      visible = !this.ray.intersectObject(this.world, true).length;
      this.ray.far = Infinity;
    }
    this.leader.hidden = !visible;
    if (!visible) return;
    const plate = this.codex.plates[index];
    this.leader.textContent = plate.plateCode + " / " + plate.name;
    this.leader.style.left = (ndc.x * 0.5 + 0.5) * 100 + "%";
    this.leader.style.top = (0.5 - ndc.y * 0.5) * 100 + "%";
  }
  frame(ms) {
    const dt = Math.min(0.05, Math.max(0, (ms - (this.last ?? ms)) / 1000));
    this.last = ms;
    this.clock += dt;
    this.rig.tick(dt, this.clock);
    const forward = this.camera.getWorldDirection(V()),
      eye = this.camera.position;
    this.aim
      .lerp(
        forward,
        this.rig.locked || this.rig.reading || this.rig.reduced
          ? 1
          : 1 - Math.exp((-Math.LN2 * dt) / 0.065),
      )
      .normalize();
    const grip = V(this.camera.aspect < 0.85 ? -0.117 : -0.218, -0.184, -0.175)
      .applyQuaternion(this.camera.quaternion)
      .add(eye);
    const barrel = this.aim
      .clone()
      .add(V(0.15, 0.105, 0).applyQuaternion(this.camera.quaternion))
      .normalize();
    if (this.handset) {
      this.handset.visible = !this.rig.reading && !this.rig.locked;
      this.handset.position.copy(grip);
      this.handset.quaternion.setFromUnitVectors(V(0, 0, -1), barrel);
    }
    this.torch.position.copy(grip).addScaledVector(barrel, 0.295);
    this.torch.target.position.copy(this.torch.position).add(this.aim);
    this.dust.position.copy(this.torch.position);
    this.dust.quaternion.setFromUnitVectors(V(0, 0, -1), this.aim);
    if (!this.loaded) return;
    const t = this.clock;
    this.common.time.value = t;
    this.common.densityMod.value = 1 + 0.05 * this.sound.getAudioBands().peak;
    for (const o of this.orbs) {
      const d = o.position.distanceTo(eye);
      o.material.uniforms.steps.value =
        o.userData.index === this.active ? 40 : d < 5 ? 16 : 6;
      o.renderOrder = -Math.round(d * 1000);
      o.material.uniforms.presence.value =
        o.userData.index === this.active
          ? 1
          : Math.max(0.065, 0.66 * Math.exp(-0.46 * Math.max(0, d - 1.1)));
    }
    this.pool[0].position.copy(this.orbs[this.active].position);
    this.pool[1].position.copy(this.orbs[(this.active + 1) % 50].position);
    const age = t - this.signalStart;
    for (let i = 0; i < 10; i++) {
      const seq = this.signalKind === "synx1890" ? [1, 8, 9, 0] : [6];
      const slot = seq.indexOf(i);
      this.zoneLamps[i].scale.setScalar(
        slot >= 0 && age < 3
          ? 1 + 0.36 * Math.exp(-6 * Math.abs(age - slot * 0.46 - 0.17))
          : 1,
      );
    }
    if (this.bulbGlass)
      this.bulbGlass.emissiveIntensity = this.axsys
        ? 0.14 + 0.48 * Math.pow(Math.sin(t * 2.4), 12)
        : 5.5;
    this.lamps[0].intensity = this.axsys
      ? 0.12 + 1.8 * Math.pow(Math.sin(t * 2.4), 12)
      : 9.5;
    if (!this.lastPin || ms - this.lastPin > 140) {
      this.updateLeader();
      this.lastPin = ms;
    }
    this.optics.draw(
      this.scene,
      this.volumes,
      this.camera,
      this.rig.reduced ? 0 : t,
      this.torch.position,
      this.aim,
    );
    if (!this.host.dataset.frame) this.host.dataset.frame = "ready";
  }
  dispose() {
    this.closed = true;
    this.r.setAnimationLoop(null);
    this.observer.disconnect();
    this.rig.dispose();
    this.optics.dispose();
    disposeTree(this.scene);
    disposeTree(this.volumes);
    this.extraTextures?.forEach((t) => t.dispose());
    this.water?.getRenderTarget().dispose();
    this.probe?.dispose();
    this.r.dispose();
    this.r.domElement.remove();
    this.leader.remove();
  }
}

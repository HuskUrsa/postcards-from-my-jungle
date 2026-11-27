import { standingWater } from "./StandingWater.js";
import { computeBoundsTree, acceleratedRaycast } from "three-mesh-bvh";
import * as T from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import dracoJs from "three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url";
import dracoWasm from "three/addons/libs/draco/gltf/draco_decoder.wasm?url";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ZONE_3D, BASIN_META, HEX_ORDER } from "../data/ciphers.js";
import { WardCollision, EYE_HEIGHT } from "./WardCollision.js";
import { WardCamera } from "./WardCamera.js";
import { ashMaterial, loadPlates } from "./AshVolume.js";
import { Optics } from "./Optics.js";
const V = (x, y, z) => new T.Vector3(x, y, z);
const well = (n) => V(ZONE_3D[n][0] * 0.39, 0.04, ZONE_3D[n][2] * 0.39);
// Standing positions on the entrance-connected floor, indexed by plate.
// scripts/verify_ward_routes.mjs walks the collision mesh and checks each sightline.
const inspectionSpots = [
  [-2.92, 3.98],
  [3.08, 4.7],
  [1.64, -1.54],
  [3.8, 4.94],
  [-1, -11.38],
  [0.92, -4.42],
  [-3.64, 6.38],
  [-3.16, -0.1],
  [1.88, -0.82],
  [-2.2, -2.5],
  [-3.16, 0.86],
  [1.16, -9.46],
  [-1, -2.02],
  [-1.48, -2.5],
  [-0.76, 3.02],
  [0.68, -0.82],
  [-2.44, 1.34],
  [1.16, -2.98],
  [-0.76, -7.54],
  [-1.72, -0.1],
  [-1.96, -3.94],
  [3.8, 5.42],
  [-2.92, 1.82],
  [2.36, -2.98],
  [0.92, -1.54],
  [0.68, -14.5],
  [2.12, -1.78],
  [1.4, -1.3],
  [-3.16, 4.22],
  [2.84, 3.98],
  [-3.16, 1.34],
  [0.2, -0.34],
  [-0.52, -12.58],
  [2.84, 0.86],
  [-3.4, 1.1],
  [2.36, 2.78],
  [-3.4, 5.42],
  [3.8, 5.18],
  [-2.44, 2.06],
  [0.92, -10.42],
  [-3.16, 4.22],
  [2.6, 1.82],
  [1.16, -0.82],
  [2.12, 2.78],
  [-4.6, 3.26],
  [4.52, 7.58],
  [-0.76, -8.26],
  [1.64, -1.54],
  [-1.48, -2.5],
  [-2.2, -2.5],
];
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
      "Flooded ward. Move with WASD, turn with the mouse or arrow keys. Inspect a light with E.",
    );
    this.r.domElement.tabIndex = 0;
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
      // Stand clear of the bed frame and the granite pier without moving either scan.
      if (i === 41) pos.set(2.7, 1.32, 0.58);
      if (i === 47) pos.set(2.25, 1.08, -2.74);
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
    const draco = new DRACOLoader().setDecoderPath({
      js: dracoJs,
      wasm: dracoWasm,
    });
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
        computeBoundsTree.call(o.geometry, { targetLeafSize: 12 });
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
    this.water = standingWater(maps[3][0], maps[3][2]);
    this.scene.add(this.water);
    this.rig.collision = new WardCollision(this.world);
    this.rig.inspectionPoint = (pos, radius, angle) =>
      this.inspectionPoint(pos, radius, angle);
    if (this.pendingFocus != null) this.focusDemon(this.pendingFocus);
    this.handset = handset.scene;
    this.scene.add(this.handset);
    this.handset.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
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
  inspectionPoint(pos, radius, angle = 0) {
    const index = this.orbs.findIndex((orb) => orb.position === pos);
    // The two oblique archival views share the same collision and reachability audit.
    let spot = inspectionSpots[index];
    if (index === 14 && angle === Math.PI / 4) spot = [0.034, 2.504];
    if (index === 14 && angle === Math.PI / 2) spot = [0.69, 0.92];
    return V(spot[0], EYE_HEIGHT, spot[1]);
  }
  focusDemon(i, { fromGaze = false } = {}) {
    this.active = i;
    this.encountered.add(i);
    if (fromGaze) return;
    if (!this.rig.collision) {
      this.pendingFocus = i;
      return;
    }
    this.pendingFocus = null;
    const obj = this.orbs[i];
    this.rig.focus(obj.position, obj.scale.x);
  }
  pick(e) {
    if (this.rig.paused || !this.loaded) return;
    const aim = new T.Vector2();
    if (e) {
      const bounds = this.r.domElement.getBoundingClientRect();
      aim.set(
        ((e.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((e.clientY - bounds.top) / bounds.height) * 2,
      );
    }
    this.ray.setFromCamera(aim, this.camera);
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
          Math.max(0, along - Math.sqrt(radius * radius - perp)),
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
    let highlight = null;
    if (!this.rig.paused) {
      this.ray.setFromCamera(new T.Vector2(), this.camera);
      highlight = this.firstOrbOnRay();
    }
    if (this.highlight === highlight) return;
    this.highlight = highlight;
    const visible = this.highlight != null;
    this.host.dataset.targeted = String(visible);
    this.leader.hidden = !visible;
    if (!visible) return;
    const plate = this.codex.plates[this.highlight];
    this.leader.textContent = plate.name + " · Inspect";
  }
  frame(ms) {
    const dt = Math.min(0.05, Math.max(0, (ms - (this.last ?? ms)) / 1000));
    this.last = ms;
    this.clock += dt;
    this.rig.tick(dt, this.clock);
    const forward = this.camera.getWorldDirection(V()),
      eye = this.camera.position;
    this.aim.copy(forward);
    const grip = V(this.camera.aspect < 0.85 ? -0.117 : -0.218, -0.184, -0.175)
      .applyQuaternion(this.camera.quaternion)
      .add(eye);
    const barrel = this.aim
      .clone()
      .add(V(0.15, 0.105, 0).applyQuaternion(this.camera.quaternion))
      .normalize();
    // Draw the wrist back when the lamp nose approaches masonry.
    if (this.loaded && !this.rig.paused) {
      const nose = grip.clone().addScaledVector(barrel, 0.39);
      const extension = nose.clone().sub(eye);
      this.ray.set(eye, extension.clone().normalize());
      this.ray.far = extension.length() + 0.04;
      const hit = this.ray.intersectObject(this.world, true)[0];
      if (hit)
        grip.addScaledVector(
          this.ray.ray.direction,
          hit.distance - this.ray.far,
        );
      this.ray.far = Infinity;
    }
    if (this.handset) {
      this.handset.visible = !this.rig.reading && !this.rig.locked;
      this.handset.position.copy(grip);
      this.handset.quaternion.setFromUnitVectors(V(0, 0, -1), barrel);
    }
    this.torch.position.copy(grip).addScaledVector(barrel, 0.295);
    this.torch.target.position.copy(this.torch.position).add(this.aim);
    if (!this.loaded) return;
    const t = this.clock;
    this.common.time.value = t;
    this.common.densityMod.value = 1 + 0.05 * this.sound.getAudioBands().peak;
    this.updateLeader();
    for (const o of this.orbs) {
      const d = o.position.distanceTo(eye);
      const gazed = o.userData.index === this.highlight;
      o.material.uniforms.attention.value = T.MathUtils.damp(
        o.material.uniforms.attention.value,
        Number(gazed),
        10,
        dt,
      );
      o.material.uniforms.steps.value =
        gazed || o.userData.index === this.active ? 32 : d < 5 ? 18 : 8;
      o.renderOrder = -Math.round(d * 1000);
      o.material.uniforms.presence.value =
        gazed || o.userData.index === this.active
          ? 1
          : Math.max(0.28, 0.86 * Math.exp(-0.23 * Math.max(0, d - 1.1)));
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
    this.r.dispose();
    this.r.domElement.remove();
    this.leader.remove();
  }
}

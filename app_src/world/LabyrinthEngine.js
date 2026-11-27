// Three.js r187 + Custom GLSL Shaders + Post-Processing Interactive 3D Decimal Labyrinth
// All 50 DDPM-1000 demons physically inhabit the canonical 10-zone CCRU Numogram sanctuary.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  ZONE_3D,
  SYZYGIES,
  CURRENTS,
  GATES,
  HEX_ORDER,
  BASIN_META,
} from "../data/ciphers.js";

// ---------------------------------------------------------------------------
// Custom GLSL Shaders (Shaders.com-inspired procedural optics, GLSL ES 3.00 via ShaderMaterial)
// ---------------------------------------------------------------------------

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uAudioBass;
  uniform float uAxsys;
  uniform vec3 uAccentColor;
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec3(0.0, uTime * 0.03, 0.0);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vWorldDir);
    float n1 = fbm(d * 2.6 + vec3(uTime * 0.025, 0.0, -uTime * 0.02));
    float n2 = fbm(d * 5.2 - vec3(0.0, uTime * 0.04, uTime * 0.03));
    float horizon = exp(-abs(d.y + 0.06) * 4.5);

    vec3 voidCol = vec3(0.014, 0.011, 0.015);
    vec3 smokeCol = vec3(0.065, 0.038, 0.035);
    vec3 glowCol = mix(vec3(0.45, 0.08, 0.09), uAccentColor, 0.55);

    vec3 col = mix(voidCol, smokeCol, smoothstep(0.25, 0.82, n1));
    col += glowCol * horizon * (0.22 + 0.35 * n2 + uAudioBass * 0.42);
    col += vec3(0.22, 0.16, 0.09) * pow(max(0.0, n1 * n2), 2.5) * 0.45;

    if (uAxsys > 0.01) {
      float stripe = sin(d.y * 90.0 + uTime * 14.0) * 0.5 + 0.5;
      col = mix(col, col.bgr + vec3(0.25, 0.02, 0.04) * stripe, uAxsys * 0.65);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const FLOOR_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uAudioBass;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float dist = length(pos.xy);
    pos.z += sin(dist * 0.55 - uTime * 1.4) * (0.04 + uAudioBass * 0.22);
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FLOOR_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uAudioBass;
  uniform float uPulseProgress;
  uniform vec3 uPulseOrigin;
  uniform vec3 uPulseColor;
  uniform float uAxsys;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash2(i + vec2(0.0, 0.0)), hash2(i + vec2(1.0, 0.0)), u.x),
      mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float r = length(p);
    float fade = smoothstep(46.0, 8.0, r);
    if (fade < 0.01) discard;

    // Liquid obsidian domain-warped ripples
    float w1 = noise2(p * 0.22 + vec2(uTime * 0.14, -uTime * 0.09));
    float w2 = noise2(p * 0.55 + vec2(w1 * 1.8 - uTime * 0.18, w1 * 1.4));
    float ripple = smoothstep(0.35, 0.85, w2);

    // Cartier-precision concentric decimal compass rings & 10 radial spokes
    float rings = smoothstep(0.045, 0.0, abs(fract(r * 0.18) - 0.5));
    float ang = atan(p.y, p.x);
    float spokes = smoothstep(0.018, 0.0, abs(sin(ang * 5.0))) * smoothstep(2.2, 6.0, r);
    float majorRing = smoothstep(0.08, 0.0, abs(r - 12.5)) + smoothstep(0.08, 0.0, abs(r - 21.0));

    // Shockwave ring on summon / click
    float dPulse = length(vWorldPos.xz - uPulseOrigin.xz);
    float pulseRadius = uPulseProgress * 38.0;
    float shock = smoothstep(1.9, 0.0, abs(dPulse - pulseRadius)) * (1.0 - uPulseProgress);

    vec3 obsidian = vec3(0.018, 0.016, 0.022);
    vec3 liquidGold = vec3(0.58, 0.44, 0.24);
    vec3 crimson = vec3(0.76, 0.10, 0.13);

    vec3 col = obsidian + vec3(0.045, 0.028, 0.028) * ripple * (1.0 + uAudioBass * 1.8);
    col += liquidGold * (rings * 0.14 + spokes * 0.08 + majorRing * 0.34);
    col += crimson * smoothstep(14.0, 0.0, r) * (0.09 + uAudioBass * 0.28);
    col += uPulseColor * shock * 1.65;

    if (uAxsys > 0.01) {
      float gridGlitch = step(0.92, fract(p.x * 0.7 + uTime * 3.0)) * step(0.85, fract(p.y * 0.7));
      col += crimson * gridGlitch * uAxsys * 0.9;
    }

    gl_FragColor = vec4(col * fade, fade * 0.96);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Demon 3D Relief Relic Shader: real luminance-driven 3D height extrusion + optical Fresnel + audio ripple!
const DEMON_VERT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uHover;
  uniform float uActive;
  uniform float uAudioBass;
  uniform float uAxsys;
  uniform float uSeed;
  varying vec2 vUv;
  varying float vLum;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 tex = texture2D(uMap, uv).rgb;
    float lum = dot(tex, vec3(0.299, 0.587, 0.114));
    vLum = lum;

    // 3D relief extrusion of bright DDPM specimen anatomy + subtle organic breathing + audio surge
    vec3 pos = position;
    float radial = smoothstep(0.72, 0.08, length(uv - 0.5));
    float relief = lum * radial * (0.28 + uHover * 0.16 + uActive * 0.24 + uAudioBass * 0.45);
    float breath = sin(uTime * 1.8 + uSeed * 6.28 + length(uv - 0.5) * 6.0) * (0.018 + uAudioBass * 0.06);
    pos.z += relief + breath * radial;

    if (uAxsys > 0.01) {
      pos.x += sin(uv.y * 34.0 + uTime * 16.0 + uSeed) * 0.028 * uAxsys;
    }

    // Approximate perturbed normal from neighboring luminance for sculptural Fresnel sheen
    float eps = 1.0 / 64.0;
    float lx = dot(texture2D(uMap, uv + vec2(eps, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
    float ly = dot(texture2D(uMap, uv + vec2(0.0, eps)).rgb, vec3(0.299, 0.587, 0.114));
    vec3 displacedNormal = normalize(vec3((lum - lx) * 2.2, (lum - ly) * 2.2, 1.0));

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * displacedNormal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const DEMON_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uHover;
  uniform float uActive;
  uniform float uAudioBass;
  uniform float uAxsys;
  uniform float uIsSyzygy;
  uniform float uEncountered;
  varying vec2 vUv;
  varying float vLum;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec2 uv = vUv;
    // Subtle chromatic optical dispersion when hovered, focused, or audio-pulsing
    float ab = 0.002 + (uHover * 0.005) + (uActive * 0.004) + (uAudioBass * 0.012) + (uAxsys * 0.018);
    vec2 dir = (uv - 0.5) * ab;
    float r = texture2D(uMap, clamp(uv + dir, 0.002, 0.998)).r;
    float g = texture2D(uMap, uv).g;
    float b = texture2D(uMap, clamp(uv - dir, 0.002, 0.998)).b;
    vec3 col = vec3(r, g, b);

    // Balanced darkroom optical lift so 64x64 internal texture stays razor-crisp without clipping into bloom
    col = pow(max(col, 0.0), vec3(0.98)) * (1.0 + uHover * 0.14 + uActive * 0.08 + uAudioBass * 0.24);

    // Sculptural Fresnel rim sheen in champagne gold & imperial crimson
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, normalize(vWorldNormal)), 0.0), 2.6);
    vec3 rimCol = mix(vec3(0.78, 0.62, 0.36), vec3(0.86, 0.14, 0.16), uActive * 0.65 + uAudioBass * 0.5);
    col += rimCol * fresnel * (0.28 + uHover * 0.45 + uActive * 0.55);

    // Soft glass frame edge + subtle optical hairline
    vec2 edgeD = min(uv, 1.0 - uv);
    float border = smoothstep(0.022, 0.0, min(edgeD.x, edgeD.y));
    vec3 frameCol = uIsSyzygy > 0.5 ? vec3(0.85, 0.69, 0.40) : (uActive > 0.5 ? vec3(0.88, 0.18, 0.20) : vec3(0.45, 0.37, 0.26));
    if (uEncountered > 0.5 && uActive < 0.5) {
      frameCol = mix(frameCol, vec3(0.78, 0.62, 0.36), 0.7);
    }
    col = mix(col, frameCol * (0.65 + uHover * 0.6 + uActive * 0.8), border * 0.85);

    // Delicate scan shimmer when audio plays or hovered
    float scan = sin(uv.y * 128.0 - uTime * 5.0) * 0.025 * (0.25 + uHover + uAudioBass * 2.0);
    col += vec3(scan);

    gl_FragColor = vec4(col, 0.98);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Flowing energy spline conduit shader (Syzygies, Currents, Gates, Summon beams)
const FLOW_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLOW_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uSpeed;
  uniform float uOpacity;
  uniform float uPulseScale;
  varying vec2 vUv;

  void main() {
    float flow = fract(vUv.x * uPulseScale - uTime * uSpeed);
    float packet = smoothstep(0.0, 0.22, flow) * smoothstep(0.55, 0.18, flow);
    float core = 0.25 + packet * 1.45;
    gl_FragColor = vec4(uColor * core, uOpacity * (0.35 + packet * 0.65));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Monolith Fresnel obsidian shader
const MONOLITH_VERT = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MONOLITH_FRAG = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uRimColor;
  uniform float uHighlight;
  uniform float uTime;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, normalize(vWorldNormal)), 0.0), 2.8);
    float band = smoothstep(0.02, 0.0, abs(fract(vWorldPos.y * 0.55 - uTime * 0.08) - 0.5)) * 0.18;
    vec3 col = uBaseColor + uRimColor * (fresnel * (0.55 + uHighlight * 1.1) + band * (0.4 + uHighlight));
    gl_FragColor = vec4(col, 0.96);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Atmospheric ash / spore motes
const PARTICLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uAudioBass;
  attribute float aSize;
  attribute float aPhase;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y += mod(uTime * (0.16 + aPhase * 0.18) + aPhase * 22.0, 26.0) - 13.0;
    p.x += sin(uTime * 0.35 + aPhase * 12.0) * (0.35 + uAudioBass * 0.8);
    p.z += cos(uTime * 0.28 + aPhase * 9.0) * (0.35 + uAudioBass * 0.8);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * (1.0 + uAudioBass * 0.9) * (180.0 / max(-mv.z, 1.0));
    vAlpha = smoothstep(48.0, 6.0, -mv.z) * (0.35 + 0.45 * sin(uTime * 1.2 + aPhase * 20.0));
    gl_Position = projectionMatrix * mv;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 2.2);
    gl_FragColor = vec4(uColor * soft, vAlpha * soft);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Post-processing subtle optical chromatic vignette & Axsys diagonal tear pass
const OpticalPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAxsys: { value: 0 },
    uAudioPeak: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAxsys;
    uniform float uAudioPeak;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      if (uAxsys > 0.01) {
        float tear = sin(uv.y * 28.0 + uTime * 22.0) * 0.0045 * uAxsys;
        uv.x += tear;
      }
      float shift = 0.0009 + uAudioPeak * 0.0035 + uAxsys * 0.007;
      vec2 offset = (uv - 0.5) * shift * 2.0;
      float r = texture2D(tDiffuse, clamp(uv + offset, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).g;
      float b = texture2D(tDiffuse, clamp(uv - offset, 0.0, 1.0)).b;
      vec3 col = vec3(r, g, b);

      // Gentle luxury optical vignette
      float vig = smoothstep(0.98, 0.32, length(vUv - 0.5));
      col *= mix(0.68, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

function makeCrestTexture(zone, particle) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);

  // Subtle champagne ring
  ctx.strokeStyle = "rgba(201, 169, 110, 0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#f4efe6";
  ctx.font = '600 108px "Bodoni Moda", Georgia, serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(zone), 128, 118);

  ctx.fillStyle = "#c9a96e";
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.fillText(particle.toUpperCase(), 128, 192);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LabyrinthEngine {
  constructor(container, codex, soundEngine, callbacks) {
    this.container = container;
    this.codex = codex;
    this.soundEngine = soundEngine;
    this.cb = callbacks || {};

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.keys = new Set();
    this.pointer = new THREE.Vector2(-9, -9);
    this.pointerPx = { x: 0, y: 0 };
    this.pointerActive = false;
    this.isDragging = false;
    this.downPos = { x: 0, y: 0 };

    this.activeIndex = 0;
    this.hoveredIndex = -1;
    this.hoveredZone = -1;
    this.encountered = new Set([0]);
    this.axsysMode = false;
    this.axsysTarget = 0;
    this.axsysValue = 0;
    this.showBasins = false;
    this.showHex = false;
    this.katakUnlocked = false;
    this.entered = false;
    this.autoOrbit = true;

    this.pulseProgress = 1.0;
    this.pulseOrigin = new THREE.Vector3(0, 0, 0);
    this.pulseColor = new THREE.Color("#c82222");

    // Camera transition state
    this.camLerp = {
      active: false,
      targetPos: new THREE.Vector3(0, 5.5, 25),
      targetLook: new THREE.Vector3(0, 0.2, 0),
    };

    this.demonMeshes = [];
    this.demonGroups = [];
    this.zoneMonoliths = new Map();
    this.flowMaterials = [];

    this.initScene();
    this.buildEnvironment();
    this.buildNumogramArchitecture();
    this.buildDemons();
    this.buildTethers();
    this.bindEvents();
    this.startLoop();
  }

  initScene() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060407, 0.0175);

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 180);
    this.camera.position.set(16.5, 8.2, 26.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    // Post-processing composer (RenderPass + subtle Cartier UnrealBloom + OpticalPost + Output)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.38, 0.55, 0.62);
    this.composer.addPass(this.bloomPass);
    this.opticalPass = new ShaderPass(OpticalPostShader);
    this.composer.addPass(this.opticalPass);
    this.composer.addPass(new OutputPass());

    // Smooth inertia OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.62;
    this.controls.zoomSpeed = 0.85;
    this.controls.panSpeed = 0.7;
    this.controls.maxDistance = 44;
    this.controls.minDistance = 2.4;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.target.set(0, 0.4, 0);

    // Sculptural warm-bronze + crimson key lighting
    this.scene.add(new THREE.AmbientLight(0x282022, 1.4));
    const key = new THREE.DirectionalLight(0xf6ead4, 1.5);
    key.position.set(14, 22, 16);
    this.scene.add(key);

    this.cursorLight = new THREE.PointLight(0xd42228, 3.2, 22, 1.5);
    this.cursorLight.position.set(0, 4, 0);
    this.scene.add(this.cursorLight);

    this.raycaster = new THREE.Raycaster();
  }

  buildEnvironment() {
    // Abyssal Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uAudioBass: { value: 0 },
        uAxsys: { value: 0 },
        uAccentColor: { value: new THREE.Color("#b81d24") },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(92, 48, 32), this.skyMat));

    // Liquid-Obsidian Ritual Floor
    this.floorMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uAudioBass: { value: 0 },
        uPulseProgress: { value: 1.0 },
        uPulseOrigin: { value: new THREE.Vector3(0, 0, 0) },
        uPulseColor: { value: new THREE.Color("#c82222") },
        uAxsys: { value: 0 },
      },
      vertexShader: FLOOR_VERT,
      fragmentShader: FLOOR_FRAG,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(46, 96), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -5.6;
    this.scene.add(floor);

    // 1,400 Floating Atmospheric Ash / Champagne Spores
    const count = this.reducedMotion ? 350 : 1400;
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 4 + Math.random() * 34;
      const th = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(th) * r;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 2] = Math.sin(th) * r;
      sizes[i] = 0.6 + Math.random() * 1.9;
      phases[i] = Math.random();
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    pGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    pGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    this.particleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uAudioBass: { value: 0 },
        uColor: { value: new THREE.Color("#d4b483") },
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
    });
    this.scene.add(new THREE.Points(pGeo, this.particleMat));
  }

  buildNumogramArchitecture() {
    const zoneMetaMap = Object.fromEntries(this.codex.zones.map((z) => [z.zone, z]));

    // 10 Architectural Zone Monoliths
    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.72, 4.4, 6);
    const ringGeo = new THREE.TorusGeometry(1.05, 0.018, 12, 64);

    for (let z = 0; z <= 9; z++) {
      const [x, y, zc] = ZONE_3D[z];
      const group = new THREE.Group();
      group.position.set(x, y, zc);

      const defaultRim = [3, 6].includes(z)
        ? new THREE.Color("#9fb8d4")
        : [9, 0].includes(z)
        ? new THREE.Color("#c82222")
        : new THREE.Color("#c9a96e");

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          uBaseColor: { value: new THREE.Color("#0c0a0d") },
          uRimColor: { value: defaultRim.clone() },
          uHighlight: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: MONOLITH_VERT,
        fragmentShader: MONOLITH_FRAG,
      });

      const pillar = new THREE.Mesh(pillarGeo, mat);
      pillar.userData = { type: "zone", zone: z };
      group.add(pillar);

      // Rotating sculptural Cartier champagne-gold orbital ring around monolith crown
      const ringMat = new THREE.MeshBasicMaterial({
        color: defaultRim,
        transparent: true,
        opacity: 0.48,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI * 0.42;
      ring.position.y = 1.6;
      group.add(ring);

      // Floating high-DPI numeral + phonetic particle crest
      const crestTex = makeCrestTexture(z, zoneMetaMap[z]?.particle || "");
      const crestMat = new THREE.SpriteMaterial({
        map: crestTex,
        transparent: true,
        depthWrite: false,
      });
      const crest = new THREE.Sprite(crestMat);
      crest.position.set(0, 3.0, 0);
      crest.scale.set(1.75, 1.75, 1);
      group.add(crest);

      this.scene.add(group);
      this.zoneMonoliths.set(z, { group, pillar, mat, ring, ringMat, defaultRim });
    }

    // 5 Syzygy Bridges (crimson-gold twin connections)
    const addFlowCurve = (pts, colorHex, radius, speed, opacity, pulseScale = 3.0) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const tube = new THREE.TubeGeometry(curve, 48, radius, 8, false);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(colorHex) },
          uSpeed: { value: speed },
          uOpacity: { value: opacity },
          uPulseScale: { value: pulseScale },
        },
        vertexShader: FLOW_VERT,
        fragmentShader: FLOW_FRAG,
      });
      this.flowMaterials.push(mat);
      const mesh = new THREE.Mesh(tube, mat);
      this.scene.add(mesh);
      return mesh;
    };

    for (const [a, b] of SYZYGIES) {
      const pa = ZONE_3D[a];
      const pb = ZONE_3D[b];
      const mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2 + 0.35, (pa[2] + pb[2]) / 2];
      addFlowCurve([pa, mid, pb], "#e0282e", 0.062, 0.48, 0.88, 2.5);
    }

    // 5 Primary Currents
    for (const cur of CURRENTS) {
      const pa = ZONE_3D[cur.from[0]];
      const pb = ZONE_3D[cur.from[1]];
      const mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
      const dest = ZONE_3D[cur.to];
      const arc = [(mid[0] + dest[0]) / 2, Math.max(mid[1], dest[1]) + 1.55, (mid[2] + dest[2]) / 2];
      addFlowCurve([mid, arc, dest], "#dfbc78", 0.044, 0.62, 0.72, 3.5);
    }

    // Triangular Gates (secondary secret time-holes)
    for (const g of GATES) {
      if (g.from === g.to) continue;
      const p1 = ZONE_3D[g.from];
      const p2 = ZONE_3D[g.to];
      const mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2 - 1.2, (p1[2] + p2[2]) / 2];
      addFlowCurve([p1, mid, p2], "#883a34", 0.018, 0.28, 0.32, 4.0);
    }

    // Iron Law of Six (1->2->4->8->7->5->1) toggleable golden orbital crown
    const hexPts = [...HEX_ORDER, HEX_ORDER[0]].map((z) => {
      const p = ZONE_3D[z];
      return [p[0], p[1] + 2.2, p[2]];
    });
    this.hexMesh = addFlowCurve(hexPts, "#e4be74", 0.055, 0.65, 0.92, 6.0);
    this.hexMesh.visible = false;

    // Katak Convergence Secret Beam (unlocked when visiting both Zone 5 & Zone 4!)
    const p54 = [
      (ZONE_3D[5][0] + ZONE_3D[4][0]) / 2,
      (ZONE_3D[5][1] + ZONE_3D[4][1]) / 2 + 0.5,
      (ZONE_3D[5][2] + ZONE_3D[4][2]) / 2,
    ];
    const p1 = ZONE_3D[1];
    const p4 = ZONE_3D[4];
    this.katakGroup = new THREE.Group();
    const k1 = addFlowCurve(
      [p54, [(p54[0] + p1[0]) / 2, 3.2, (p54[2] + p1[2]) / 2], p1],
      "#ff3338",
      0.085,
      1.1,
      0.95,
      4.0
    );
    const k2 = addFlowCurve(
      [p4, [(p4[0] + p1[0]) / 2, -2.0, (p4[2] + p1[2]) / 2], p1],
      "#f2c97d",
      0.075,
      1.1,
      0.95,
      4.0
    );
    this.katakGroup.add(k1, k2);
    this.katakGroup.visible = false;
    this.scene.add(this.katakGroup);
  }

  buildDemons() {
    const loader = new THREE.TextureLoader();
    const relicGeo = new THREE.PlaneGeometry(1.48, 1.48, 48, 48);
    const syzGeo = new THREE.PlaneGeometry(1.92, 1.92, 48, 48);

    // Distribute all 50 demons deterministically along the canonical 3D architecture
    // with clean spatial separation so zero plates collide!
    const pairBuckets = new Map();
    this.codex.plates.forEach((plate, idx) => {
      const [za, zb] = plate.zones;
      const pa = new THREE.Vector3(...ZONE_3D[za]);
      const pb = new THREE.Vector3(...ZONE_3D[zb]);
      const mid = pa.clone().add(pb).multiplyScalar(0.5);

      const isSyz = plate.kind === "syzygy_apex";
      let pos;
      if (isSyz) {
        // Syzygy Apexes float grandly above the midpoint of their 5 twin bridges
        pos = mid.clone().add(new THREE.Vector3(0, 2.35, 0));
      } else {
        // Fan out cleanly in a golden-angle sanctuary constellation weighted toward their two parent zones!
        const golden = idx * 2.399963229728653;
        const radialSpread = 2.6 + (idx % 5) * 0.95;
        const heightOffset = ((idx % 7) - 3) * 0.72;
        const offset = new THREE.Vector3(
          Math.cos(golden) * radialSpread,
          heightOffset + 0.6,
          Math.sin(golden) * radialSpread
        );
        // Pull 55% toward canonical pair midpoint + 45% toward sanctuary spiral so every entity stays near its zones
        pos = mid.clone().multiplyScalar(0.68).add(offset);
        // Keep clear of floor
        pos.y = Math.max(-3.6, Math.min(6.4, pos.y));
      }

      // Gentle collision nudge against already placed demons
      for (let pass = 0; pass < 4; pass++) {
        for (const existing of this.demonGroups) {
          const d = pos.distanceTo(existing.userData.basePos);
          if (d < 2.25) {
            const push = pos.clone().sub(existing.userData.basePos);
            if (push.lengthSq() < 0.001) push.set(Math.cos(idx), 0.4, Math.sin(idx));
            push.normalize().multiplyScalar((2.28 - d) * 0.65);
            pos.add(push);
          }
        }
      }

      const tex = loader.load(`./${plate.image}`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: tex },
          uTime: { value: 0 },
          uHover: { value: 0 },
          uActive: { value: idx === 0 ? 1 : 0 },
          uAudioBass: { value: 0 },
          uAxsys: { value: 0 },
          uSeed: { value: (idx * 0.137) % 1.0 },
          uIsSyzygy: { value: isSyz ? 1.0 : 0.0 },
          uEncountered: { value: idx === 0 ? 1.0 : 0.0 },
        },
        vertexShader: DEMON_VERT,
        fragmentShader: DEMON_FRAG,
      });

      const group = new THREE.Group();
      group.position.copy(pos);
      group.userData = {
        index: idx,
        plate,
        basePos: pos.clone(),
        hoverVal: 0,
        activeVal: idx === 0 ? 1 : 0,
        mat,
      };

      const mesh = new THREE.Mesh(isSyz ? syzGeo : relicGeo, mat);
      mesh.userData = { type: "demon", index: idx };
      group.add(mesh);

      // For Syzygy Apexes, crown them with a rotating golden diamond halo
      if (isSyz) {
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(1.22, 1.255, 4),
          new THREE.MeshBasicMaterial({
            color: 0xd4af68,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.72,
          })
        );
        halo.position.z = -0.02;
        group.add(halo);
        group.userData.halo = halo;
      }

      this.scene.add(group);
      this.demonGroups.push(group);
      this.demonMeshes.push(mesh);
      pairBuckets.set(plate.address, idx);
    });
  }

  buildTethers() {
    // Dynamic glowing crimson summoning beams linking active/hovered demon to its two parent Zone monoliths
    const makeBeam = () => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: 0xd6242a,
        transparent: true,
        opacity: 0.85,
      });
      const line = new THREE.Line(geo, mat);
      this.scene.add(line);
      return line;
    };
    this.tetherA = makeBeam();
    this.tetherB = makeBeam();
    this.updateTethers(0);
  }

  updateTethers(idx) {
    const grp = this.demonGroups[idx];
    if (!grp) return;
    const [za, zb] = grp.userData.plate.zones;
    const pDemon = grp.position;
    const pA = new THREE.Vector3(...ZONE_3D[za]);
    const pB = new THREE.Vector3(...ZONE_3D[zb]);
    this.tetherA.geometry.setFromPoints([pDemon, pA]);
    this.tetherB.geometry.setFromPoints([pDemon, pB]);

    // Highlight parent monoliths
    this.zoneMonoliths.forEach((m, z) => {
      m.mat.uniforms.uHighlight.value = z === za || z === zb ? 1.0 : 0.0;
    });
  }

  triggerPulse(worldPos, colorHex = "#c82222") {
    this.pulseProgress = 0.0;
    this.pulseOrigin.copy(worldPos);
    this.pulseColor.set(colorHex);
    this.floorMat.uniforms.uPulseOrigin.value.copy(worldPos);
    this.floorMat.uniforms.uPulseColor.value.copy(this.pulseColor);
  }

  focusDemon(idx, { glide = true, snap = false, silent = false } = {}) {
    const total = this.demonGroups.length;
    const clamped = ((idx % total) + total) % total;
    this.activeIndex = clamped;
    this.encountered.add(clamped);
    this.autoOrbit = false;

    const grp = this.demonGroups[clamped];
    grp.userData.mat.uniforms.uEncountered.value = 1.0;

    // Update sky accent color subtly by Numogram region
    const reg = grp.userData.plate.region;
    if (reg.includes("Warp")) this.skyMat.uniforms.uAccentColor.value.set("#5c85b8");
    else if (reg.includes("Plex")) this.skyMat.uniforms.uAccentColor.value.set("#b81d24");
    else this.skyMat.uniforms.uAccentColor.value.set("#b68642");

    this.updateTethers(clamped);
    this.triggerPulse(grp.position, grp.userData.plate.kind === "syzygy_apex" ? "#d4af68" : "#c82222");

    if (glide || snap) {
      // Find an unobstructed camera vantage looking inward across the 3D sanctuary toward the focused demon
      const demonPos = grp.position.clone();
      const baseDir = demonPos.clone().setY(0);
      if (baseDir.lengthSq() < 0.2) baseDir.set(0, 0, 1);
      baseDir.normalize();

      const isMobile = window.innerWidth <= 960;
      const camDist = isMobile ? 4.95 : 4.05;

      // Helper: distance from a 3D point p to line segment [a, b]
      const segDist = (p, a, b) => {
        const ab = b.clone().sub(a);
        const lenSq = ab.lengthSq();
        if (lenSq < 1e-6) return p.distanceTo(a);
        const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / lenSq));
        return p.distanceTo(a.clone().addScaledVector(ab, t));
      };

      const scoreVantage = (candPos, dirVec) => {
        let minClear = 99;
        // Check clearance against all other 49 demon relics
        for (let i = 0; i < this.demonGroups.length; i++) {
          if (i === clamped) continue;
          const dp = this.demonGroups[i].position;
          const dSeg = segDist(dp, candPos, demonPos);
          const dCam = dp.distanceTo(candPos);
          minClear = Math.min(minClear, dSeg, dCam * 0.9);
        }
        // Check clearance against all 10 tall obsidian Zone monoliths
        for (let z = 0; z <= 9; z++) {
          const [mx, my, mz] = ZONE_3D[z];
          const mTop = new THREE.Vector3(mx, my + 1.8, mz);
          const mMid = new THREE.Vector3(mx, my, mz);
          const mBot = new THREE.Vector3(mx, my - 1.8, mz);
          for (const mp of [mTop, mMid, mBot]) {
            const dSeg = segDist(mp, candPos, demonPos);
            const dCam = mp.distanceTo(candPos);
            minClear = Math.min(minClear, dSeg - 0.35, dCam - 0.35);
          }
        }
        // Prefer outward positions so the camera looks back through the glowing labyrinth cathedral
        const outwardBias = dirVec.dot(baseDir) * 0.45;
        return Math.min(minClear, 3.2) + outwardBias;
      };

      let bestPos = null;
      let bestDir = baseDir.clone();
      let bestScore = -999;

      for (let k = 0; k < 12; k++) {
        const angle = (k / 12) * Math.PI * 2;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const dir = new THREE.Vector3(
          baseDir.x * cosA - baseDir.z * sinA,
          0,
          baseDir.x * sinA + baseDir.z * cosA
        ).normalize();
        const candPos = demonPos
          .clone()
          .addScaledVector(dir, camDist)
          .add(new THREE.Vector3(0, 0.22, 0));
        candPos.y = Math.max(-3.6, candPos.y);
        const s = scoreVantage(candPos, dir);
        if (s > bestScore) {
          bestScore = s;
          bestPos = candPos;
          bestDir = dir;
        }
      }

      const targetPos = bestPos;
      // Offset look target slightly right on desktop (so demon sits cleanly left-center beside the right drawer)
      // or slightly downward on mobile (so demon floats cleanly above the bottom drawer)
      const rightVec = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), bestDir).normalize();
      const lookOffset = isMobile
        ? new THREE.Vector3(0, -0.82, 0)
        : rightVec.multiplyScalar(0.92);
      const targetLook = demonPos.clone().add(lookOffset);

      this.camLerp.targetPos.copy(targetPos);
      this.camLerp.targetLook.copy(targetLook);
      if (snap) {
        this.camera.position.copy(targetPos);
        this.controls.target.copy(targetLook);
        this.controls.update();
        grp.lookAt(this.camera.position);
        this.camLerp.active = false;
      } else {
        this.camLerp.active = true;
        if (!silent) this.soundEngine.playGlide();
      }
    }
  }

  flyToOverview() {
    this.autoOrbit = true;
    this.camLerp.targetPos.set(16.5, 9.2, 26.5);
    this.camLerp.targetLook.set(0, 0.3, 0);
    this.camLerp.active = true;
    this.soundEngine.playGlide();
  }

  setEntered(val) {
    this.entered = Boolean(val);
    if (this.entered) {
      this.autoOrbit = false;
      this.focusDemon(this.activeIndex, { glide: true, silent: true });
    }
  }

  setBasins(flag) {
    this.showBasins = Boolean(flag);
    this.zoneMonoliths.forEach((m, z) => {
      const col = this.showBasins ? new THREE.Color(BASIN_META[z].color) : m.defaultRim;
      m.mat.uniforms.uRimColor.value.copy(col);
      m.ringMat.color.copy(col);
    });
  }

  setHex(flag) {
    this.showHex = Boolean(flag);
    if (this.hexMesh) this.hexMesh.visible = this.showHex;
  }

  setAxsys(flag) {
    this.axsysMode = Boolean(flag);
    this.axsysTarget = this.axsysMode ? 1.0 : 0.0;
    this.triggerPulse(new THREE.Vector3(0, 0, 0), "#ff1e27");
  }

  unlockKatak() {
    this.katakUnlocked = true;
    if (this.katakGroup) this.katakGroup.visible = true;
    this.triggerPulse(new THREE.Vector3(...ZONE_3D[1]), "#f2c97d");
  }

  bindEvents() {
    const dom = this.renderer.domElement;

    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    };
    window.addEventListener("resize", this._onResize);

    this._onPointerMove = (e) => {
      this.pointerActive = true;
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.pointerPx.x = e.clientX;
      this.pointerPx.y = e.clientY;
    };
    dom.addEventListener("pointermove", this._onPointerMove);

    this._onPointerDown = (e) => {
      this.isDragging = true;
      this.downPos = { x: e.clientX, y: e.clientY };
      this.camLerp.active = false;
      this.autoOrbit = false;
    };
    dom.addEventListener("pointerdown", this._onPointerDown);

    this._onPointerUp = (e) => {
      this.isDragging = false;
      const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
      if (dist < 6) this.handleClick();
    };
    dom.addEventListener("pointerup", this._onPointerUp);

    this._onKeyDown = (e) => {
      if (document.activeElement && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "q", "e"].includes(k)) {
        this.keys.add(k);
        this.camLerp.active = false;
        this.autoOrbit = false;
      }
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
  }

  handleClick() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const demonHits = this.raycaster.intersectObjects(this.demonMeshes, false);
    if (demonHits.length > 0) {
      const idx = demonHits[0].object.userData.index;
      this.cb.onSelectDemon?.(idx);
      return;
    }
    const pillars = Array.from(this.zoneMonoliths.values()).map((m) => m.pillar);
    const zoneHits = this.raycaster.intersectObjects(pillars, false);
    if (zoneHits.length > 0) {
      const z = zoneHits[0].object.userData.zone;
      this.triggerPulse(new THREE.Vector3(...ZONE_3D[z]), "#d4af68");
      this.cb.onSelectZone?.(z);
    }
  }

  updateFlight(dt) {
    if (this.keys.size === 0) return;
    const speed = 11.5 * dt;
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() > 0.001) forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const delta = new THREE.Vector3();
    if (this.keys.has("w")) delta.addScaledVector(forward, speed);
    if (this.keys.has("s")) delta.addScaledVector(forward, -speed);
    if (this.keys.has("d")) delta.addScaledVector(right, speed);
    if (this.keys.has("a")) delta.addScaledVector(right, -speed);
    if (this.keys.has("e")) delta.y += speed * 0.7;
    if (this.keys.has("q")) delta.y -= speed * 0.7;

    this.camera.position.add(delta);
    this.controls.target.add(delta);
    this.camera.position.y = Math.max(-4.0, Math.min(18.0, this.camera.position.y));
  }

  updateRaycastHover() {
    if (!this.pointerActive || this.isDragging || !this.entered) {
      if (this.hoveredIndex !== -1) {
        this.hoveredIndex = -1;
        this.cb.onHoverChange?.(null);
      }
      return;
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.demonMeshes, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.index;
      this.renderer.domElement.style.cursor = "pointer";
      if (idx !== this.hoveredIndex) {
        this.hoveredIndex = idx;
        const p = this.demonGroups[idx].userData.plate;
        this.soundEngine.playHover(p.zones[0]);
      }
      this.cb.onHoverChange?.({
        index: idx,
        plate: this.demonGroups[idx].userData.plate,
        x: this.pointerPx.x,
        y: this.pointerPx.y,
      });
    } else {
      const pillars = Array.from(this.zoneMonoliths.values()).map((m) => m.pillar);
      const zHits = this.raycaster.intersectObjects(pillars, false);
      if (zHits.length > 0) {
        const z = zHits[0].object.userData.zone;
        this.renderer.domElement.style.cursor = "pointer";
        this.hoveredIndex = -1;
        this.cb.onHoverChange?.({
          zone: z,
          x: this.pointerPx.x,
          y: this.pointerPx.y,
        });
      } else {
        this.renderer.domElement.style.cursor = "grab";
        if (this.hoveredIndex !== -1) this.hoveredIndex = -1;
        this.cb.onHoverChange?.(null);
      }
    }
  }

  startLoop() {
    this.renderer.setAnimationLoop(() => {
      this.timer.update();
      const dt = Math.min(this.timer.getDelta(), 0.05);
      const t = this.timer.getElapsed();
      const bands = this.soundEngine.getAudioBands();

      // Smooth Axsys glitch blend
      this.axsysValue += (this.axsysTarget - this.axsysValue) * Math.min(1, dt * 4.5);

      // Update expanding floor shockwave
      if (this.pulseProgress < 1.0) {
        this.pulseProgress = Math.min(1.0, this.pulseProgress + dt * 0.72);
        this.floorMat.uniforms.uPulseProgress.value = this.pulseProgress;
      }

      // Update environment uniforms
      this.skyMat.uniforms.uTime.value = t;
      this.skyMat.uniforms.uAudioBass.value = bands.bass;
      this.skyMat.uniforms.uAxsys.value = this.axsysValue;

      this.floorMat.uniforms.uTime.value = t;
      this.floorMat.uniforms.uAudioBass.value = bands.bass;
      this.floorMat.uniforms.uAxsys.value = this.axsysValue;

      this.particleMat.uniforms.uTime.value = t;
      this.particleMat.uniforms.uAudioBass.value = bands.bass;

      this.opticalPass.uniforms.uTime.value = t;
      this.opticalPass.uniforms.uAxsys.value = this.axsysValue;
      this.opticalPass.uniforms.uAudioPeak.value = bands.peak;
      this.bloomPass.strength = 0.36 + bands.peak * 0.42 + this.axsysValue * 0.35;

      for (const fm of this.flowMaterials) fm.uniforms.uTime.value = t;

      // Animate Zone Monoliths
      this.zoneMonoliths.forEach((m, z) => {
        m.mat.uniforms.uTime.value = t;
        m.ring.rotation.z = t * (0.28 + z * 0.03);
      });

      // Animate all 50 Demon Relics (billboard smoothly toward camera + gentle levitation + active/hover uniforms)
      for (let i = 0; i < this.demonGroups.length; i++) {
        const g = this.demonGroups[i];
        const ud = g.userData;
        const isAct = i === this.activeIndex;
        const isHov = i === this.hoveredIndex;

        ud.hoverVal += ((isHov ? 1 : 0) - ud.hoverVal) * Math.min(1, dt * 8);
        ud.activeVal += ((isAct ? 1 : 0) - ud.activeVal) * Math.min(1, dt * 6);

        const floatY = this.reducedMotion ? 0 : Math.sin(t * 0.95 + i * 0.7) * 0.14;
        g.position.set(
          ud.basePos.x,
          ud.basePos.y + floatY + ud.hoverVal * 0.18 + ud.activeVal * 0.14,
          ud.basePos.z
        );

        // Smooth gaze toward camera
        g.lookAt(this.camera.position);

        const s = 1.0 + ud.hoverVal * 0.12 + ud.activeVal * 0.28 + (isAct ? bands.bass * 0.08 : 0);
        g.scale.setScalar(s);

        if (ud.halo) ud.halo.rotation.z = t * 0.35 + i;

        ud.mat.uniforms.uTime.value = t;
        ud.mat.uniforms.uHover.value = ud.hoverVal;
        ud.mat.uniforms.uActive.value = ud.activeVal;
        ud.mat.uniforms.uAudioBass.value = isAct ? bands.bass : bands.bass * 0.2;
        ud.mat.uniforms.uAxsys.value = this.axsysValue;
      }

      // Keep active tether locked to levitating active demon
      if (this.demonGroups[this.activeIndex]) {
        this.updateTethers(this.activeIndex);
        this.cursorLight.position.lerp(this.demonGroups[this.activeIndex].position, 0.08);
      }

      // Auto-orbit gently on intro or Overview mode
      if (this.autoOrbit && !this.reducedMotion) {
        const angle = t * 0.11 + 0.55;
        this.camera.position.x = Math.sin(angle) * 24.0;
        this.camera.position.z = Math.cos(angle) * 24.0;
        this.camera.position.y = 8.0 + Math.sin(t * 0.23) * 1.2;
        this.controls.target.lerp(new THREE.Vector3(0, 0.2, 0), 0.04);
      } else if (this.camLerp.active) {
        const k = Math.min(1, dt * 4.2);
        this.camera.position.lerp(this.camLerp.targetPos, k);
        this.controls.target.lerp(this.camLerp.targetLook, k);
        if (
          this.camera.position.distanceTo(this.camLerp.targetPos) < 0.06 &&
          this.controls.target.distanceTo(this.camLerp.targetLook) < 0.06
        ) {
          this.camLerp.active = false;
        }
      }

      this.updateFlight(dt);
      this.controls.update();
      this.updateRaycastHover();

      if (this.cb.onFrameAudio) this.cb.onFrameAudio(bands);

      this.composer.render();
    });
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    this.renderer.domElement.removeEventListener("pointermove", this._onPointerMove);
    this.renderer.domElement.removeEventListener("pointerdown", this._onPointerDown);
    this.renderer.domElement.removeEventListener("pointerup", this._onPointerUp);
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

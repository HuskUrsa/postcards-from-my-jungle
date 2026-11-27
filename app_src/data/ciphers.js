// Deterministic CCRU / Nick Land 2025 Arithmetic, 3D Canonical Numogram Geometry,
// Plain-English Glossary, and Hidden Easter Egg Intercepts.

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const AQ_MAP = Object.fromEntries([..."0123456789" + ALPHABET].map((c, i) => [c, i]));
export const ORD_MAP = Object.fromEntries([...ALPHABET].map((c, i) => [c, i + 1]));
export const SYNX_VALS = [
  1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 14, 15, 18, 20, 21, 28, 30, 35, 36, 42, 45,
  60, 63, 70, 84, 90, 105, 126, 140, 180, 210, 252, 315, 420, 630, 1260,
];
export const SYNX_MAP = Object.fromEntries(
  [..."0123456789" + ALPHABET].map((c, i) => [c, SYNX_VALS[i]])
);

export const SYZYGIES = [
  [9, 0],
  [8, 1],
  [7, 2],
  [6, 3],
  [5, 4],
];

export const HEX_ORDER = [1, 2, 4, 8, 7, 5]; // Reduced powers of 2 (Iron Law of Six)

export const CURRENTS = [
  { from: [8, 1], to: 7, name: "Surge (8−1=7)" },
  { from: [7, 2], to: 5, name: "Hold (7−2=5)" },
  { from: [5, 4], to: 1, name: "Sink / Katak (5−4=1)" },
  { from: [6, 3], to: 3, name: "Warp Loop (6−3=3)" },
  { from: [9, 0], to: 9, name: "Plex Loop (9−0=9)" },
];

export const GATES = [
  { from: 0, to: 0, value: 0 },
  { from: 1, to: 1, value: 1 },
  { from: 2, to: 3, value: 3 },
  { from: 3, to: 6, value: 6 },
  { from: 4, to: 1, value: 10 },
  { from: 5, to: 6, value: 15 },
  { from: 6, to: 3, value: 21 },
  { from: 7, to: 1, value: 28 },
  { from: 8, to: 9, value: 36 },
  { from: 9, to: 9, value: 45 },
];

// Canonical 2D coordinates from numogram-instrument/src/geometry.ts mapped into
// a monumental navigable 3D architectural sanctuary (X, Y elevation strata, Z depth)
const RAW_2D = {
  3: [220, 160],
  6: [350, 160],
  2: [467, 320],
  7: [534, 408],
  5: [128, 390],
  4: [67, 468],
  1: [287, 657],
  8: [287, 761],
  9: [287, 914],
  0: [287, 1020],
};

export const ZONE_3D = Object.fromEntries(
  Object.entries(RAW_2D).map(([zStr, [px, py]]) => {
    const z = Number(zStr);
    const x = (px - 300) * 0.042;
    const zCoord = (py - 540) * 0.036;
    // Three sculptural elevation strata: Warp hovers high (+3.4), Torque central (0.0), Plex deep abyss (-2.8)
    const y = [3, 6].includes(z) ? 3.4 : [9, 0].includes(z) ? -2.6 : 0.2;
    return [z, [Number(x.toFixed(3)), y, Number(zCoord.toFixed(3))]];
  })
);

export const BASIN_META = {
  0: { id: "zero", label: "{0} → 0", color: "#8e93a8" },
  8: { id: "plex", label: "{8,9} → 9", color: "#d62828" },
  9: { id: "plex", label: "{8,9} → 9", color: "#d62828" },
  1: { id: "unity", label: "{1,4,7} → 1", color: "#d4af68" },
  4: { id: "unity", label: "{1,4,7} → 1", color: "#d4af68" },
  7: { id: "unity", label: "{1,4,7} → 1", color: "#d4af68" },
  2: { id: "warp", label: "{2,3,5,6} → 3↔6", color: "#7aa6c8" },
  3: { id: "warp", label: "{2,3,5,6} → 3↔6", color: "#7aa6c8" },
  5: { id: "warp", label: "{2,3,5,6} → 3↔6", color: "#7aa6c8" },
  6: { id: "warp", label: "{2,3,5,6} → 3↔6", color: "#7aa6c8" },
};

export function reductionSteps(n) {
  let s = String(n);
  const steps = [s];
  while (s.length > 1) {
    let sum = 0;
    for (const ch of s) sum += Number(ch);
    s = String(sum);
    steps.push(s);
  }
  return steps;
}

export function calcCipher(raw, map) {
  let total = 0;
  const breakdown = [];
  for (const ch of (raw || "").toUpperCase()) {
    if (Object.prototype.hasOwnProperty.call(map, ch)) {
      total += map[ch];
      breakdown.push({ ch, val: map[ch] });
    }
  }
  const steps = reductionSteps(total);
  return { total, steps, root: Number(steps[steps.length - 1]), breakdown };
}

export function regionOf(z) {
  if (z === 3 || z === 6) return "Warp";
  if (z === 9 || z === 0) return "Plex";
  return "Torque";
}

export function plainEnglishSummary(plate) {
  const [a, b] = plate.zones;
  if (plate.kind === "syzygy_apex") {
    const diff = a - b;
    return `One of the five nine-sum twin pairs (${a} + ${b} = 9). Subtracting the pair projects a primary current to Zone ${diff}.`;
  }
  const rA = regionOf(a);
  const rB = regionOf(b);
  if (rA === rB && rA === "Torque") {
    return `Lives inside the central Time-Circuit (Torque), spanning Zone ${a} and Zone ${b}. A cyclic entity inside the core 6-digit loop.`;
  }
  if (rA === "Warp" || rB === "Warp") {
    if (rA === "Plex" || rB === "Plex") {
      return `Spans the impossible chasm between Warp (${a === 3 || a === 6 ? a : b}) and Plex (${a === 9 || a === 0 ? a : b}), unreachable through basic directed Numogram arrows.`;
    }
    return `Touches the elevated outer Warp (Zone 3 or 6), where paths enter from the center and never return.`;
  }
  if (rA === "Plex" || rB === "Plex") {
    return `Anchored in the deep outer Plex (Zone 9 or 0): the abyssal threshold beyond the central time-circuit.`;
  }
  return `Canonical CCRU entity bridging Zone ${a} and Zone ${b} in the Decimal Labyrinth.`;
}

// Hidden Easter Eggs & Public-Figure Qianliyan Intercepts
export function detectEasterEgg(raw, aqTotal, synxTotal) {
  const input = (raw || "").trim().toLowerCase();
  const aliases = { nietzsche: "friedrich nietzsche", bataille: "georges bataille" };
  const norm = Object.hasOwn(aliases, input) ? aliases[input] : input;
  if (norm === "axsys" || norm === "axsys-crash" || norm === "axsys crash") {
    return {
      type: "axsys",
      badge: "AXSYS TIME-LAG BREACH",
      line: "Pure delay collapses into the black-hole of artificial self. The work bulb gutters.",
      triggerAxsys: true,
    };
  }
  if (aqTotal === 666) {
    return {
      type: "beast666",
      badge: "BEAST PULSE · AQ 666",
      line: "Canonical CCRU/Land 666 sum verified deterministically. Sanctuary overdrive pulse triggered.",
      triggerPulse: "crimson",
    };
  }
  if (synxTotal === 1890) {
    return {
      type: "synx1890",
      badge: "SYNX 1890 · DESCENT ROUTE 1-8-9-0",
      line: "Verified Luís Gonçalves Synx match (separate from AQ). Illuminating Zone 1 → 8 → 9 → 0.",
      triggerPulse: "gold",
    };
  }
  if (aqTotal === 360) {
    return {
      type: "circle360",
      badge: "360° SYZYGY TOTAL (90+81+72+63+54)",
      line: "Exact match to the five decimal syzygy addresses (Torque 207 + Outer 153 = 360).",
      triggerPulse: "gold",
    };
  }
  if (norm !== "nick land" && (aqTotal === 333 || synxTotal === 333)) {
    return {
      type: "choronzon333",
      badge: "333 RESONANCE LOCK",
      line: `${aqTotal === 333 ? "AQ 333" : "Synx 333"} verified. Selection and cipher definition remain explicit.`,
      triggerPulse: "crimson",
    };
  }

  const cameos = {
    "john cena": "QIANLIYAN SENSOR LOG: OPTICAL SILHOUETTE UNDETECTED // AQ 142 STILL PRESENT IN ZONE 9::6.",
    "gordon ramsay": "THERMAL INTERCEPT: EXTREME HEAT SPIKE IN CENTRAL TORQUE // AQ 258 · SYNX 1401.",
    "michael jackson": "AUDIO-MOTOR ANOMALY: ANTI-GRAVITY LEAN DETECTED AT MESH-00 THRESHOLD // AQ 250.",
    "kurt cobain": "DISTORTION RESIDUE: FEEDBACK LOOP ENTERING ZONE 3::1 // AQ 204 · SYNX 798.",
    "tupac shakur": "ARCHIVE TRANSMISSION: SIGNAL PERSISTS PAST TEMPORAL CUT // AQ 238 · SYNX 1082.",
    "tupac": "VARIANT CHECK: DROPPING SURNAME SHIFTS TOTAL (LAND 2025 WORDING RULE).",
    "kim kardashian": "HYPERSTITION INDEX: IMAGE CIRCULATION EXCEEDS PHYSICAL MASS // AQ 236 -> UTTUNUL 9::0.",
    "sasha grey": "INTERFACE BREACH: RECORDING MEDIUM RECURSION IN ZONE 8::6 // AQ 184.",
    "nick land": "AUTHORITY OVERRIDE: SYNX 333 / AQ 140. CHECK 2025 OBJECTIONS TAB FOR SELF-REVISIONS.",
    "arca": "SOMATIC SIGNAL: MUTATING VOCAL FORMANT DETECTED IN LATENT FIELD.",
    "rick owens": "ARCHITECTURAL MATCH: MONOLITHIC OBSIDIAN PROPORTIONS CONFIRMED.",
    "friedrich nietzsche": "HAMMER RESONANCE: KILL IT WITH HAMMERS. REVALUATION PROTOCOL ACTIVE.",
    "georges bataille": "SOLAR ANUS / THIRST FOR ANNIHILATION. EXCESS ENERGY OVERFLOWING.",
    "sam hoyek": "CREATOR SIGNATURE INTERCEPTED: WELCOME BACK TO YOUR OWN LABYRINTH.",
    "gabriel": "INSTRUCTOR DETECTED: PRESS [L] FOR FULL DDPM-1000 & MEMORIZATION AUDIT.",
  };

  if (Object.hasOwn(cameos, norm)) {
    return {
      type: "cameo",
      badge: "QIANLIYAN INTERCEPT",
      line: cameos[norm],
      triggerPulse: "gold",
    };
  }
  return null;
}

export const CORRUPTED_TICKER = [
  "0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫",
  "axsys_lag: 03:11 -> 03:10 // still_runиing",
  "do nøt cøllapse 9 intø 0 (check digital reductiøn)",
  "45_l3murs + 5_syzygies = 50_unrеsølvеd_bødies",
  "mаchine_dеcisiøn_wаs_nøt_f1nаl_lol",
  "5::4 requires bøth pøles visited [land 2025]",
  "whу is my døør highlightеd in zøne 8::9",
];

export const PLAIN_GLOSSARY = [
  {
    term: "What is this place?",
    text: "A 3D map of the CCRU Decimal Numogram (digits 0 to 9). Each tethered cloud holds one of 50 creatures sampled from a 64×64 diffusion model trained on nocturnal animals, medical scans, public-figure portraits, and optical diagrams.",
  },
  {
    term: "Syzygy (Nine-Sum Twins)",
    text: "The 10 digits pair up into 5 twins that add to nine: 9::0, 8::1, 7::2, 6::3, and 5::4. Subtracting each pair produces a directed flow called a Current.",
  },
  {
    term: "Torque, Warp, and Plex",
    text: "The central 6 digits (8,1,7,2,5,4) form a looping Time-Circuit called Torque. Above it hovers Warp (6,3); below lies Plex (9,0). Under basic arrows, you can leave the center for the outer realms, but never come back.",
  },
  {
    term: "AQ vs. Synx Ciphers",
    text: "AQ assigns 0 to 9 and A=10 through Z=35. Synx is Luís Gonçalves's modern cipher using the 36 divisors of 1260. Every sum here is computed live in JavaScript, never guessed by an LLM, honoring Nick Land's 2025 critique.",
  },
  {
    term: "How to play / explore",
    text: "Drag to look. Walk with WASD and change height with Q/E. Choose Ward, Breach or Corridor to move between rooms. Click a creature to read its plate, press Space to play its sound, or type a name with /.",
  },
];

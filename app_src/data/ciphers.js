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
  { from: [5, 4], to: 1, name: "Sink (5−4=1)" },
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

export const FLOOR_ROUTES = [
  ...CURRENTS.map(({ from, to, name }) => ({
    id: from[0] === 5 ? "sink" : "current-" + from[0],
    kind: "current",
    from, to,
    label: name.split(" (")[0],
  })),
  ...GATES.filter(g => g.from !== 0).map(({ from, to, value }) => ({
    id: from === 4 ? "gate" : "gate-" + from,
    kind: "gate",
    from: [from], to, value,
    label: "Gate " + value,
  })),
];

export function floorRouteAt(kind, zone) {
  return FLOOR_ROUTES.find(route => route.kind === kind && route.from.includes(zone));
}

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
  8: { id: "plex", label: "{8,9} → 9", color: "#a68ba4" },
  9: { id: "plex", label: "{8,9} → 9", color: "#a68ba4" },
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
  if (plate.kind === "syzygy_apex")
    return `The two poles add to nine. Open both contacts and the current drains to Zone ${a - b}.`;
  const poles = [regionOf(a), regionOf(b)];
  if (poles.includes("Warp") && poles.includes("Plex"))
    return "One pole registers in Warp. The other registers in Plex. No current crosses the gap between them.";
  if (poles.includes("Warp"))
    return "The upper contact opens onto Warp. The current enters the little circuit between Six and Three and stays there.";
  if (poles.includes("Plex"))
    return "One lead runs beneath the ward to Plex. At this depth the returning signal sounds like the outgoing one.";
  return `Both leads are live inside Torque. The pulse crosses Zone ${a}, then Zone ${b}, on the central time circuit.`;
}

export function detectEasterEgg(raw, aqTotal, synxTotal) {
  const input = (raw || "").trim().toLowerCase();
  const aliases = { nietzsche: "friedrich nietzsche", bataille: "georges bataille" };
  const norm = Object.hasOwn(aliases, input) ? aliases[input] : input;
  if (/^axsys(?:[ -]crash)?$/.test(norm)) {
    return {
      type: "axsys",
      badge: "AXSYS / OPEN CONTACT",
      line: "The bulb goes out. Its reflection stays on a little longer.",
      triggerAxsys: true,
    };
  }
  if (aqTotal === 666) {
    return {
      type: "beast666",
      badge: "BEAST PULSE / 666",
      line: "Three knocks travel up the conduit. Something knocks back from inside the meter.",
      triggerPulse: "crimson",
    };
  }
  if (synxTotal === 1890) {
    return {
      type: "synx1890",
      badge: "SYNX / 1890",
      line: "Trace the lit contacts in order. One. Eight. Nine. Zero.",
      triggerPulse: "gold",
    };
  }
  if (aqTotal === 360) {
    return {
      type: "circle360",
      badge: "CLOSED CIRCUIT / 360",
      line: "All five twin contacts draw current. The needle makes one full turn.",
      triggerPulse: "gold",
    };
  }
  if (norm !== "nick land" && (aqTotal === 333 || synxTotal === 333)) {
    return {
      type: "choronzon333",
      badge: "RESONANCE LOCK / 333",
      line: `The ${aqTotal === 333 ? "AQ" : "Synx"} needle catches at 333. The other dial keeps spinning.`,
      triggerPulse: "crimson",
    };
  }

  const transmissions = {
    "john cena": "The pressure pad records a full body. On the image plate the doorway is empty.",
    "gordon ramsay": "The enamel blisters around the probe. Someone has chalked a temperature on the tiles.",
    "michael jackson": "The heel marks stop several inches short of the wall. The toe marks continue up it.",
    "kurt cobain": "String feedback leaks through the socket marked 3::1.",
    "tupac shakur": "The tape runs off its spool. The voice carries on under the desk.",
    "tupac": "The surname has rubbed off the label. The receiver opens on a different bed.",
    "kim kardashian": "One body crosses the pressure plate. The contact printer issues a second exposure, then a third.",
    "sasha grey": "On the tape, a hand threads this tape through the heads.",
    "nick land": "333 on the Synx dial. Under the glass a second hand scratches 140.",
    "arca": "The vowels change shape halfway down the tube.",
    "rick owens": "The coat stands upright in the empty recess. Its hem is wet.",
    "friedrich nietzsche": "Small hammer blows pass from bedrail to bedrail.",
    "georges bataille": "There is sunlight under the drain cover. The bulb overhead is cold.",
    "sam hoyek": "Somebody has signed for this plate before. The ink comes off on your fingers.",
    "gabriel": "A voice reads the ward numbers aloud. Several doors answer to the same number.",
  };

  if (Object.hasOwn(transmissions, norm)) {
    return {
      type: "cameo",
      badge: "QIANLIYAN INTERCEPT",
      line: transmissions[norm],
      triggerPulse: "gold",
    };
  }
  return null;
}

export const CORRUPTED_TICKER = [
  "0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫",
  "axsys_lag 03:11 → 03:10 // still_runиing",
  "last cøntact in the fløør drain",
  "45_l3murs + 5_syzygies = 50_unrеsølvеd_bødies",
  "both pøles wet // sink current øpen",
];

export const PLAIN_GLOSSARY = [
  {
    term: "Plate",
    text: "There are fifty exposures on the register. Each hangs by a wire in the ward and carries a name and a tape.",
  },
  {
    term: "Syzygy",
    text: "Two poles whose numbers add to nine. Touch both to draw a current. The difference between the two numbers gives its destination.",
  },
  {
    term: "Torque, Warp, Plex",
    text: "Torque carries the six-number circuit. Three and Six belong to Warp. Nine and Zero belong to Plex.",
  },
  {
    term: "Receiver dials",
    text: "The AQ dial reads digits at face value and letters from A at 10 to Z at 35. Synx counts the same marks on a second scale, the thirty-six divisors of 1260.",
  },
];

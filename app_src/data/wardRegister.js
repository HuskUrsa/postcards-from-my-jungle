import { AQ_MAP, ORD_MAP, SYNX_MAP, calcCipher } from "./ciphers.js";

// Names composed for the ward. Two different plates can share a zone pair.
const inscriptions = {
  "MESH-00": "A",
  "MESH-01": "K",
  "MESH-02": "Ba",
  "MESH-03": "Ci",
  "MESH-04": "La",
  "MESH-05": "Caa",
  "MESH-06": "Dha",
  "MESH-07": "Dai",
  "MESH-08": "Maa",
  "MESH-09": "Dak",
  "MESH-10": "Edda",
  "MESH-11": "Ekh",
  "MESH-12": "Eki",
  "MESH-13": "Nak",
  "MESH-14": "Eaka",
  "MESH-15": "Xah",
  "MESH-16": "Odo",
  "MESH-17": "Fakh",
  "MESH-18": "Xu",
  "MESH-19": "Odha",
  "MESH-20": "Obak",
  "MESH-21": "Poba",
  "MESH-22": "Pebba",
  "MESH-23": "Gobba",
  "MESH-24": "Phaba",
  "MESH-25": "Graba",
  "MESH-26": "Padha",
  "MESH-27": "Ghoj",
  "MESH-28": "Qamm",
  "MESH-29": "Harr",
  "MESH-30": "Qanad",
  "MESH-31": "Hyma",
  "MESH-32": "Hukh",
  "MESH-33": "Qut",
  "MESH-34": "Qome",
  "MESH-35": "Zhob",
  "MESH-36": "Ilul",
  "MESH-37": "Rhagl",
  "MESH-38": "Innia",
  "MESH-39": "Ixio",
  "MESH-40": "Innak",
  "MESH-41": "Ikur",
  "MESH-42": "Rucha",
  "MESH-43": "Ragnab",
  "MESH-44": "Rhamm",
  "SYZ-90": "Ipex",
  "SYZ-81": "Qere",
  "SYZ-72": "Gath",
  "SYZ-63": "Ope",
  "SYZ-54": "Eadh",
};

function inscriptionCipher(name, map) {
  const { total, root, steps } = calcCipher(name, map);
  return { total, root, steps: steps.map(Number), normalized: name.toUpperCase() };
}

export function wardRegister(source) {
  if (!source) return null;
  const plates = source.plates.map((plate) => {
    const name = inscriptions[plate.plateCode];
    const [high, low] = plate.zones;
    const ciphers = {
      aq: inscriptionCipher(name, AQ_MAP),
      synx: inscriptionCipher(name, SYNX_MAP),
      ordinal: inscriptionCipher(name, ORD_MAP),
    };
    const target = 10 * high + low;
    const initialRoot = calcCipher(name[0], AQ_MAP).root;
    if (ciphers.aq.total !== target || initialRoot !== high)
      throw new Error("Invalid inscription at " + plate.plateCode);
    return {
      ...plate, formerName: plate.name, historicalCiphers: plate.ciphers, name, ciphers,
      land2025Audit: {
        ...plate.land2025Audit, targetAQ: target, actualAQ: ciphers.aq.total,
        initial: name[0], initialRoot, totalMatches: true, initialMatchesHighZone: true,
      },
    };
  });
  const figures = source.figures.map((figure) => ({
    ...figure,
    summonsName: plates[figure.summonsPlate].name,
  }));
  return { ...source, plates, figures };
}

const normalize = (text) =>
  text.normalize("NFKC").toLowerCase().trim().replace(/[’‘]/g, "'").replace(/\s+/g, " ");

export function resolveSummon(plates, text) {
  const key = normalize(text);
  if (/^axsys(?:[ -]crash)?$/.test(key))
    return plates.findIndex((plate) => plate.plateCode === "MESH-44");
  const index = plates.findIndex((p) =>
    [p.name, p.formerName, p.plateCode, ...(p.aliases ?? [])].some(
      (alias) => alias && normalize(alias) === key,
    ),
  );
  return index >= 0 ? index : calcCipher(text, AQ_MAP).total % plates.length;
}

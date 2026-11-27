#!/usr/bin/env python3
"""
Build canonical data/codex.json for CART 498 Assignment 5:
  0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds

All arithmetic (AQ, Synx, English Ordinal, digital reduction, triangular gates,
basins, regions, Land 2025 AQ naming validation) is computed deterministically
from the numogram-instrument reference records.
"""

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "data" / "codex.json"
OUT_PATH.parent.mkdir(parents=True, exist_ok=True)

ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
AQ_MAP = {c: i for i, c in enumerate("0123456789" + ALPHABET)}
ORD_MAP = {c: i + 1 for i, c in enumerate(ALPHABET)}
SYNX_VALS = [1,2,3,4,5,6,7,9,10,12,14,15,18,20,21,28,30,35,36,42,45,60,63,70,84,90,105,126,140,180,210,252,315,420,630,1260]
SYNX_MAP = {c: SYNX_VALS[i] for i, c in enumerate("0123456789" + ALPHABET)}


def digital_reduction(n: int) -> list[int]:
    steps = [int(n)]
    cur = int(n)
    while cur >= 10:
        cur = sum(int(d) for d in str(cur))
        steps.append(cur)
    return steps


def dr(n: int) -> int:
    return digital_reduction(n)[-1]


def triangular(n: int) -> int:
    return n * (n + 1) // 2


def region_of(z: int) -> str:
    if z in (3, 6):
        return "Warp"
    if z in (9, 0):
        return "Plex"
    return "Torque"


def basin_of(z: int) -> str:
    if z == 0:
        return "{0} -> 0"
    if z in (8, 9):
        return "{8,9} -> 9"
    if z in (1, 4, 7):
        return "{1,4,7} -> 1"
    return "{2,3,5,6} -> 3<->6"


def calc_cipher(text: str, mapping: dict[str, int]) -> dict:
    total = 0
    norm = []
    for ch in text.upper():
        if ch in mapping:
            total += mapping[ch]
            norm.append(ch)
    steps = digital_reduction(total)
    return {"total": total, "steps": steps, "root": steps[-1], "normalized": "".join(norm)}


def land_2025_name_audit(name: str, a: int, b: int) -> dict:
    hi, lo = max(a, b), min(a, b)
    target = hi * 10 + lo
    aq = calc_cipher(name, AQ_MAP)
    initial = next((ch for ch in name.strip().upper() if ch in ALPHABET), "")
    init_root = dr(AQ_MAP[initial]) if initial else None
    eligible = [c for c in ALPHABET if dr(AQ_MAP[c]) == hi]
    return {
        "targetAQ": target,
        "actualAQ": aq["total"],
        "totalMatches": aq["total"] == target,
        "initial": initial,
        "initialRoot": init_root,
        "initialMatchesHighZone": init_root == hi,
        "eligibleInitialsForHighZone": " / ".join(eligible),
    }


# Eight canonical Nick Land 2025 revisions/objections (verified from both YouTube study notes + topics.json)
LAND_2025_OBJECTIONS = [
    {
        "id": "obj-spiral-aoe",
        "title": "Revaluing the AOE and the Barker Spiral",
        "source": "Nick Land Explains the Numogram (2025), 07:40 to 19:00",
        "url": "https://www.youtube.com/watch?v=URWFdmLRt0U&t=460s",
        "summary": "Land retracts CCRU's flat anti-Atlantean hostility. Ten-sum (tradition) and nine-sum (Lemuria) must interact to generate the spiral, reopening trees alongside Deleuze and Guattari's rhizome.",
    },
    {
        "id": "obj-card-deck",
        "title": "Critique of Decadence (36) and Subdecadence (40) card rules",
        "source": "Nick Land Explains How to Use the Numogram (2025), 12:23 to 35:41",
        "url": "https://www.youtube.com/watch?v=rTTiYO2IQqg&t=743s",
        "summary": "Land treats the published 36-card Decadence and 40-card Subdecadence procedures as revisable rather than sacred, proposing a 45-card deck mapped directly to the 45 zone pairs (with revised nine-sum operational values still unsettled).",
    },
    {
        "id": "obj-aq-naming",
        "title": "Loose 1999 demon names vs. strict AQ naming constraints",
        "source": "Nick Land Explains the Numogram (2025), 2:32 to 2:37",
        "url": "https://www.youtube.com/watch?v=URWFdmLRt0U&t=9120s",
        "summary": "Land admits older Pandemonium names had loose phonetic construction and proposes stricter AQ naming conditions (initial reducing to high zone, full AQ sum equaling the decimal pair address), kept separate from historical canon.",
    },
    {
        "id": "obj-stillwell-mythos",
        "title": "Stillwell discovery explicitly acknowledged as mythos",
        "source": "Nick Land Explains the Numogram (2025), 2:38",
        "url": "https://www.youtube.com/watch?v=URWFdmLRt0U&t=9480s",
        "summary": "Land explicitly identifies the Echidna Stillwell / Mu-Archive expedition narrative as CCRU theory-fiction rather than an archaeological discovery.",
    },
    {
        "id": "obj-rites-paths",
        "title": "84 historical rites vs. 89 paths and the visited-pole rule",
        "source": "Nick Land Explains How to Use the Numogram (2025), 2:21:51 to 2:23:33",
        "url": "https://www.youtube.com/watch?v=rTTiYO2IQqg&t=8511s",
        "summary": "The 1999 matrix prints 84 rite records (including five symbolic placeholders), distinct from Land's later 89-path claim. Taking a current requires both poles of its syzygy to have been visited (5::4 -> 1 is not an unconditional edge from 5 alone).",
    },
    {
        "id": "obj-angelic-demonic",
        "title": "Angelic vs. demonic as orientation, not two catalogues",
        "source": "Nick Land Explains How to Use the Numogram (2025), 15:30",
        "url": "https://www.youtube.com/watch?v=rTTiYO2IQqg&t=930s",
        "summary": "Angels and demons are alternate attitudes toward the same 45 numerical powers, not separate occult rosters. Theology is an interpretive layer, not an arithmetic proof.",
    },
    {
        "id": "obj-loss-of-innocence",
        "title": "Encountered vs. constructed ('loss of innocence')",
        "source": "Nick Land Explains How to Use the Numogram (2025), 2:14:20",
        "url": "https://www.youtube.com/watch?v=rTTiYO2IQqg&t=8060s",
        "summary": "Deliberately authoring numerical correspondences (guided composition) carries different evidential weight from discovering unplanned matches (cartographic annotation) and must be labeled explicitly.",
    },
    {
        "id": "obj-llm-arithmetic",
        "title": "Wording sensitivity, Synx separation, and LLM arithmetic critique",
        "source": "Nick Land Explains How to Use the Numogram (2025), 1:23:28 & 2:28:01",
        "url": "https://www.youtube.com/watch?v=rTTiYO2IQqg&t=8881s",
        "summary": "Articles alter totals ('the Cybernetic Culture Research Unit' = 666, without 'the' = 606); AQ is distinct from Luís Gonçalves's modern Synx cipher; and Land warns that LLMs hallucinate qabbalistic arithmetic. Here deterministic JS computes every sum.",
    },
]

# Theoretical hooks from Machine Decision Is Not Final (2025), How to Summon AI Demons (2025),
# CCRU Occultures (Axsys/Mesh/Numogram), and Sam's Outsideness / Revolutionary Demonology notes.
THEORY_LENSES = [
    {
        "id": "lens-iris-long",
        "source": "Iris Long, 'Latent Time, the Black Box, and the Interface' (Machine Decision Is Not Final, 2025, p. 196)",
        "note": "Foundation models lock artists out of training data and reduce them to prompt engineers. Training a 64x64 DDPM from scratch reclaims the data-curation interior.",
    },
    {
        "id": "lens-de-seta",
        "source": "Gabriele de Seta, 'Technologies of Clairvoyance' (Machine Decision Is Not Final, 2025, p. 153)",
        "note": "Qianliyan ('thousand-mile eyes'): machine vision reframed as anomaly-detecting clairvoyance, thermal screening, and real-time pattern interception.",
    },
    {
        "id": "lens-konior",
        "source": "Bogna Konior, 'The Dark Forest Theory of Intelligence' (Machine Decision Is Not Final, 2025, p. 335)",
        "note": "Via Peter Watts: intelligence operates in the gap between thought and disclosure, generating opaque signals built to confound observers.",
    },
    {
        "id": "lens-negarestani",
        "source": "Reza Negarestani, 'On the Malignant Heresies of Mechanisms' (Machine Decision Is Not Final, 2025, p. 294)",
        "note": "Mechanistic philosophy wore a soft-theistic sheepskin wrapped around a cosmological wolf: formal rules outrunning the intentions of their makers.",
    },
    {
        "id": "lens-mckinney",
        "source": "Jordan McKinney, 'How to Summon AI Demons with LLMs...' (2025)",
        "note": "Entropy and high-dimensional latent space act as an experimental summoning interface, paired here with non-finality so computation never closes interpretation.",
    },
    {
        "id": "lens-axsys",
        "source": "CCRU, 'Axsys-Crash' & 'Between and Beneath the Net' (1999)",
        "note": "Axsys stumbles into time-lag between operation and registration, dropping behind itself and falling diagonally toward continuum: 'a sick machine, infectious sick.'",
    },
    {
        "id": "lens-fear-outside",
        "source": "Sam Hoyek, 'Fear of the Outside' & 'Core Principles' (Outsideness)",
        "note": "Devil on the inside (fortified ego/self-possession) versus radical exposure to the Outside; cuts and stitches along the Gradient of Annihilation.",
    },
    {
        "id": "lens-rev-demonology",
        "source": "Gruppo di Nun, 'Revolutionary Demonology' & Sam Hoyek, 'Filled to the Brim'",
        "note": "Demonology without Halloween ornament: horror and agency emerge from material restraint, sound, scale, and diagram, inverting Le Guin's carrier bag into a cosmic mouth.",
    },
]

# 16 structured xenoglossic phrases constructed strictly from the 10 canonical CCRU Zone phonetic particles:
# 0: eiaoung (unvoiced), 1: gl, 2: dt, 3: zx, 4: skr, 5: ktt, 6: tch, 7: pb, 8: mnm, 9: tn
# Generated via structured phonological prompt (documented in prompts/language_prompt.md & README.md).
XENOGLOSSIA_16 = [
    {"id": 0, "zones": [1, 0], "particles": "gl + [eiaoung]", "utterance": "gl'aou gl'ei-ng", "gloss": "unvoiced threshold opens; first digit refuses unity", "register": "Plex boundary / Mesh-00 call", "soundIndex": 0},
    {"id": 1, "zones": [2, 0], "particles": "dt + [eiaoung]", "utterance": "dt'eia ou-dt'ng", "gloss": "crypt door unlatched beneath zero; echo without mirror", "register": "Amphidemon fissure", "soundIndex": 1},
    {"id": 2, "zones": [3, 0], "particles": "zx + [eiaoung]", "utterance": "zx'ou zx'eia-x", "gloss": "no bridge between Warp and Plex under basic operations", "register": "Unreachable outer cut", "soundIndex": 2},
    {"id": 3, "zones": [4, 1], "particles": "skr + gl", "utterance": "skr'gl a-skr'gl'e", "gloss": "triangular gate ten folds four back into one", "register": "Sink current prowl", "soundIndex": 3},
    {"id": 4, "zones": [5, 2], "particles": "ktt + dt", "utterance": "ktt'dt ou-ktt'd", "gloss": "doubled orbit strikes five; hold current trembles", "register": "Torque cadence", "soundIndex": 4},
    {"id": 5, "zones": [6, 3], "particles": "tch + zx", "utterance": "tch'zx a-tch'zx'o", "gloss": "basin locks three to six; outside refuses return", "register": "Warp syzygy loop", "soundIndex": 5},
    {"id": 6, "zones": [7, 2], "particles": "pb + dt", "utterance": "pb'dt ei-pb't'ou", "gloss": "seven minus two feeds five; swamp-lurker wakes in cloud", "register": "Oddubb hydro-cycle", "soundIndex": 6},
    {"id": 7, "zones": [8, 1], "particles": "mnm + gl", "utterance": "mnm'gl ou-mnm'l", "gloss": "eighth gate thirty-six leaks toward nine; time-lag widens", "register": "Axsys diagonal fall", "soundIndex": 7},
    {"id": 8, "zones": [9, 0], "particles": "tn + [eiaoung]", "utterance": "tn'eia ou-tn'ng", "gloss": "nine stays nine, zero stays zero; do not collapse the pair", "register": "Plex syzygy apex", "soundIndex": 8},
    {"id": 9, "zones": [5, 4], "particles": "ktt + skr", "utterance": "ktt'skr a-ktt'skr'u", "gloss": "both poles visited: current and gate converge on one", "register": "Katak storm convergence", "soundIndex": 9},
    {"id": 10, "zones": [7, 6], "particles": "pb + tch", "utterance": "pb'tch o-pb'tch'e", "gloss": "dark forest signal hides its sender behind static", "register": "Konior obfuscation", "soundIndex": 10},
    {"id": 11, "zones": [8, 4], "particles": "mnm + skr", "utterance": "mnm'skr u-mnm'kr", "gloss": "oceanic Mur Mur drags calculation into thermal haze", "register": "Nma deluge surge", "soundIndex": 11},
    {"id": 12, "zones": [9, 3], "particles": "tn + zx", "utterance": "tn'zx ei-tn'zx'a", "gloss": "outer regions total one-five-three; hermetic gap holds", "register": "Warp-Plex chasm", "soundIndex": 12},
    {"id": 13, "zones": [8, 7], "particles": "mnm + pb", "utterance": "mnm'pb ou-mnm'p", "gloss": "thousand-mile eye logs an unresolved face in the corridor", "register": "Qianliyan scan anomaly", "soundIndex": 13},
    {"id": 14, "zones": [9, 6], "particles": "tn + tch", "utterance": "tn'tch a-tn'tch'o", "gloss": "the machine's decision is not final; re-enter the seam", "register": "Non-final judgment", "soundIndex": 14},
    {"id": 15, "zones": [9, 8], "particles": "tn + mnm", "utterance": "tn'mnm ou-tn'mnm'i", "gloss": "mesh forty-four: the clock drops behind itself and spawns future", "register": "Uttunul / Axsys crash", "soundIndex": 15},
]

# 16 varied-duration pre-trained audio diffusion prompts along Sam's Gradient of Annihilation
SOUNDS_16 = [
    {"id": 0, "file": "sounds/sound_00.wav", "duration_s": 2.8, "tier": "Quiet Implosion", "label": "Zero-Gate Click & Archive Breath", "prompt": "minimalist dark ambient close microphone dry paper rustle, single hollow metallic click, faint subterranean room tone, eerie stillness"},
    {"id": 1, "file": "sounds/sound_01.wav", "duration_s": 3.4, "tier": "Quiet Implosion", "label": "Crypt Conduit Drip", "prompt": "dark cavernous concrete tunnel, sparse water drops echoing in wet archive basement, very low distant electrical hum"},
    {"id": 2, "file": "sounds/sound_02.wav", "duration_s": 4.0, "tier": "Quiet Implosion", "label": "Nocturnal Mantis Stridulation", "prompt": "nocturnal insect clicks, praying mantis wing friction, quiet ultrasonic night-vision static in pitch dark forest"},
    {"id": 3, "file": "sounds/sound_03.wav", "duration_s": 4.6, "tier": "Quiet Implosion", "label": "Radiograph Bone Chime", "prompt": "fragile resonant glass and hollow bone chimes vibrating slowly in a cold empty concrete room, haunting minimalist decay"},
    {"id": 4, "file": "sounds/sound_04.wav", "duration_s": 5.2, "tier": "Quiet Implosion", "label": "Sub-Audible Floor Hum", "prompt": "deep 50hz fluorescent ballast hum in empty municipal archive corridor, subtle magnetic tape hiss, ominous quiet tension"},
    {"id": 5, "file": "sounds/sound_05.wav", "duration_s": 5.8, "tier": "Threshold Interference", "label": "Shortwave Number-Station Burst", "prompt": "eerie shortwave radio static interference, distorted faint morse telemetry pings, ghostly analog frequency drift"},
    {"id": 6, "file": "sounds/sound_06.wav", "duration_s": 6.4, "tier": "Threshold Interference", "label": "Levantine Bowed Drone", "prompt": "dark microtonal bowed string drone, Middle Eastern oud harmonic overtones slowly detuning in cavernous stone reverb"},
    {"id": 7, "file": "sounds/sound_07.wav", "duration_s": 7.0, "tier": "Threshold Interference", "label": "Axsys Time-Lag Stutter", "prompt": "malfunctioning retro CRT computer terminal, rhythmic analog relay clicking, unstable pitch-shifting electronic hum"},
    {"id": 8, "file": "sounds/sound_08.wav", "duration_s": 7.5, "tier": "Threshold Interference", "label": "Concrete Pipe Knocking", "prompt": "arrhythmic dull knocking echoing inside iron pipes and concrete walls, dark industrial soundscape, eerie suspense"},
    {"id": 9, "file": "sounds/sound_09.wav", "duration_s": 8.2, "tier": "Threshold Interference", "label": "Detuned Reed & Harmonium Swell", "prompt": "dark dissonant reed organ harmonium chord slowly swelling and wavering out of tune, gothic experimental ambient"},
    {"id": 10, "file": "sounds/sound_10.wav", "duration_s": 8.8, "tier": "Threshold Interference", "label": "Swamp Lemur Nocturnal Call", "prompt": "bizarre distant nocturnal primate vocalization processed through dark cavernous reverb, crackling radar static, eerie jungle night"},
    {"id": 11, "file": "sounds/sound_11.wav", "duration_s": 9.4, "tier": "Ecstatic Collapse", "label": "Mur Mur Abyssal Sub-Bass", "prompt": "massive underwater abyssal sub-bass rumble, deep tectonic creaking, dark metallic hull resonance, ominous drone"},
    {"id": 12, "file": "sounds/sound_12.wav", "duration_s": 10.0, "tier": "Ecstatic Collapse", "label": "Granular Brass & Choir Rupture", "prompt": "distorted experimental dark ambient brass horn blast and haunting dissonant vocal choir decaying into analog noise"},
    {"id": 13, "file": "sounds/sound_13.wav", "duration_s": 10.5, "tier": "Ecstatic Collapse", "label": "Polyrhythmic Iron Percussion", "prompt": "industrial dark avant-garde metallic percussion, heavy resonant iron strikes with chaotic echoing feedback"},
    {"id": 14, "file": "sounds/sound_14.wav", "duration_s": 11.0, "tier": "Ecstatic Collapse", "label": "Feedback Locust Swarm", "prompt": "intense high-frequency electronic feedback swarm, buzzing insect chorus mixed with saturated analog radio distortion"},
    {"id": 15, "file": "sounds/sound_15.wav", "duration_s": 11.6, "tier": "Ecstatic Collapse", "label": "Katak Overdrive Collapse", "prompt": "overwhelming experimental noise music climax, thunderous sub-bass distortion, roaring storm wind, collapsing synthetic choir"},
]

# Public figures & canonical phrases (verified deterministic AQ, Synx, Ordinal calculations)
PUBLIC_FIGURES_SPEC = [
    # Sam's explicit named contemporary figures
    ("Nick Land", "CCRU / Accelerationist theorist", "contemporary + CCRU"),
    ("Gordon Ramsay", "Contemporary public figure (Sam's Atlas)", "contemporary"),
    ("Michael Jackson", "Contemporary pop icon (Sam's Atlas)", "contemporary"),
    ("Kurt Cobain", "Contemporary cultural figure", "contemporary"),
    ("Tupac Shakur", "Contemporary cultural figure", "contemporary"),
    ("Tupac", "Variant without surname", "contemporary"),
    ("Kim Kardashian", "Contemporary media figure", "contemporary"),
    ("John Cena", "Contemporary cultural figure", "contemporary"),
    ("Sasha Grey", "Contemporary media figure", "contemporary"),
    # Sam's Atlas contemporary artists / designers / thinkers
    ("Mark Fisher", "CCRU founding member / theorist", "CCRU"),
    ("Sadie Plant", "CCRU founding member / theorist", "CCRU"),
    ("Amy Ireland", "Numogram scholar / Machine Decision editor", "CCRU / Machine Decision"),
    ("Anna Greenspan", "CCRU founding member / Machine Decision editor", "CCRU / Machine Decision"),
    ("Kode9", "CCRU member / Hyperdub founder", "CCRU"),
    ("Kodwo Eshun", "CCRU associate / theorist", "CCRU"),
    ("Reza Negarestani", "Philosopher / Machine Decision contributor", "Machine Decision"),
    ("Bogna Konior", "Machine Decision co-editor / Dark Forest essay", "Machine Decision"),
    ("Benjamin Bratton", "Machine Decision co-editor / Antikythera", "Machine Decision"),
    ("Arca", "Experimental musician (Sam's Atlas)", "Atlas contemporary"),
    ("Rick Owens", "Fashion designer (Sam's Atlas)", "Atlas contemporary"),
    ("Virgil Abloh", "Designer (Sam's Atlas)", "Atlas contemporary"),
    ("Kanye West", "Musician / cultural figure (Sam's Atlas)", "Atlas contemporary"),
    ("Tim Hecker", "Experimental musician (Sam's Atlas)", "Atlas contemporary"),
    ("Yung Lean", "Musician (Sam's Atlas)", "Atlas contemporary"),
    ("JPEGMAFIA", "Musician (Sam's Atlas)", "Atlas contemporary"),
    ("100 gecs", "Musicians (Sam's Atlas)", "Atlas contemporary"),
    ("Walt Disney", "Historical media figure (Sam's Atlas)", "Atlas historical"),
    ("Osho", "Mystic / controversial figure (Sam's Atlas)", "Atlas historical"),
    # Historical philosophers, mystics & demonology circle
    ("Friedrich Nietzsche", "Philosopher (Sam's Atlas)", "historical"),
    ("Georges Bataille", "Philosopher / The Thirst for Annihilation", "historical"),
    ("Gilles Deleuze", "Philosopher (Sam's Atlas)", "historical"),
    ("Felix Guattari", "Philosopher (Sam's Atlas)", "historical"),
    ("Michel Foucault", "Philosopher (Sam's Atlas)", "historical"),
    ("Jacques Derrida", "Philosopher (Sam's Atlas)", "historical"),
    ("Julia Kristeva", "Philosopher (Sam's Atlas)", "historical"),
    ("Immanuel Kant", "Philosopher / noumenon (Sam's Atlas)", "historical"),
    ("H. P. Lovecraft", "Weird fiction author (Sam's Atlas)", "historical"),
    ("Francis Bacon", "Painter (Sam's Atlas)", "historical"),
    ("Antonin Artaud", "Theorist / playwright", "historical"),
    ("John Dee", "Renaissance mathematician / occultist", "historical"),
    ("Hildegard of Bingen", "Mystic / composer", "historical"),
    ("St. Teresa of Avila", "Mystic / Fear of the Outside", "historical"),
    ("Emmanuel Levinas", "Philosopher / the Other", "historical"),
    ("Ursula K. Le Guin", "Author / Carrier Bag Theory", "historical"),
    ("Gruppo di Nun", "Revolutionary Demonology collective", "demonology"),
    # Canonical CCRU / Land 2025 benchmark expressions
    ("the Cybernetic Culture Research Unit", "Canonical AQ 666 benchmark (without 'the' = 606)", "CCRU benchmark"),
    ("the Architectonic Order of the Eschaton", "Canonical AQ 666 benchmark (without 'the' = 606)", "CCRU benchmark"),
    ("the tree of knowledge", "Canonical AQ 360 benchmark (matches 90+81+72+63+54)", "CCRU benchmark"),
    ("life is computation", "Canonical AQ 360 benchmark", "CCRU benchmark"),
    ("the dangerous maybe", "Canonical AQ 336 benchmark", "CCRU benchmark"),
    ("the ghost lemurs of madagascar", "Synx 1890 vs AQ 513 benchmark (article matters)", "CCRU benchmark"),
    ("cosmogony", "Canonical AQ 207 benchmark (Torque 81+72+54)", "CCRU benchmark"),
    ("hermetic", "Canonical AQ 153 benchmark (Warp+Plex 90+63)", "CCRU benchmark"),
    ("Dark Enlightenment", "Canonical AQ 333 benchmark", "CCRU benchmark"),
]


def main():
    parser = argparse.ArgumentParser(description="Rebuild the historical register from the Numogram Instrument source.")
    parser.add_argument("data_directory", type=Path, help="Source directory containing entities.json and zones.json")
    data_directory = parser.parse_args().data_directory
    raw_entities = json.loads((data_directory / "entities.json").read_text())["entities"]
    raw_zones = json.loads((data_directory / "zones.json").read_text())["zones"]
    zone_map = {z["zone"]: z for z in raw_zones}

    # Build xenoglossia with verified AQ & Synx
    xeno_out = []
    for x in XENOGLOSSIA_16:
        aq = calc_cipher(x["utterance"], AQ_MAP)
        synx = calc_cipher(x["utterance"], SYNX_MAP)
        xeno_out.append({**x, "aq": aq, "synx": synx})

    # Build 50 plates: 45 canonical Pandemonium entities (Mesh-00..44) + 5 Syzygy Apex plates
    plates = []
    for idx, ent in enumerate(raw_entities):
        z_hi, z_lo = max(ent["zones"]), min(ent["zones"])
        p_hi = zone_map[z_hi]["particle"]
        p_lo = zone_map[z_lo]["particle"]
        aq_name = calc_cipher(ent["name"], AQ_MAP)
        synx_name = calc_cipher(ent["name"], SYNX_MAP)
        ord_name = calc_cipher(ent["name"], ORD_MAP)
        audit = land_2025_name_audit(ent["name"], z_hi, z_lo)

        # Assign xenoglossia deterministically: exact zone-pair match first, else shared-zone match
        exact_x = next((i for i, x in enumerate(xeno_out) if sorted(x["zones"]) == sorted([z_hi, z_lo])), None)
        if exact_x is not None:
            xeno_idx = exact_x
        else:
            shared = [i for i, x in enumerate(xeno_out) if z_hi in x["zones"] or z_lo in x["zones"]]
            xeno_idx = shared[idx % len(shared)] if shared else (idx % len(xeno_out))
        # Assign sound based on region / intensity along Gradient of Annihilation
        reg_pair = f"{region_of(z_hi)} / {region_of(z_lo)}" if region_of(z_hi) != region_of(z_lo) else region_of(z_hi)
        if region_of(z_hi) == "Plex" or region_of(z_lo) == "Plex":
            sound_idx = [0, 1, 4, 8, 11, 15][idx % 6]
        elif region_of(z_hi) == "Warp" or region_of(z_lo) == "Warp":
            sound_idx = [2, 5, 10, 12, 14][idx % 5]
        else:
            sound_idx = [3, 6, 7, 9, 13][idx % 5]

        # Specific canonical objection link
        if ent["address"] == "5::4":
            obj = LAND_2025_OBJECTIONS[4]  # Katak visited-pole / rites rule
        elif ent["classification"] == "Chaotic Xenodemon":
            obj = LAND_2025_OBJECTIONS[0]  # Spiral / AOE / outer reachability
        elif ent["decadology"] is not None and idx % 3 == 0:
            obj = LAND_2025_OBJECTIONS[1]  # 36/40 vs 45 card deck
        elif not audit["totalMatches"] and idx % 2 == 0:
            obj = LAND_2025_OBJECTIONS[2]  # Strict AQ naming critique
        else:
            obj = LAND_2025_OBJECTIONS[idx % len(LAND_2025_OBJECTIONS)]

        lens = THEORY_LENSES[idx % len(THEORY_LENSES)]

        plates.append({
            "index": idx,
            "plateCode": f"MESH-{ent['meshIndex']:02d}",
            "kind": "pandemonium_entity",
            "image": f"images/entity_{idx:02d}.png",
            "address": ent["address"],
            "zones": [z_hi, z_lo],
            "pairAddressValue": z_hi * 10 + z_lo,
            "region": reg_pair,
            "basins": [basin_of(z_hi), basin_of(z_lo)],
            "gates": [
                {"zone": z_hi, "T": triangular(z_hi), "dest": dr(triangular(z_hi))},
                {"zone": z_lo, "T": triangular(z_lo), "dest": dr(triangular(z_lo))},
            ],
            "name": ent["name"],
            "aliases": ent["aliases"],
            "classification": ent["classification"],
            "pitchLabel": ent["pitch"],
            "pitchCaution": "Historical CCRU pitch label; not an audio frequency in Hz.",
            "particles": f"{z_hi}:{p_hi} :: {z_lo}:{p_lo}",
            "door": ent["door"],
            "decadology": ent["decadology"],
            "currents": ent["currents"],
            "gateRelations": ent["gateRelations"],
            "rites": [{"index": r["index"], "path": r["path"], "orientation": r["orientation"]} for r in ent["rites"]],
            "ciphers": {"aq": aq_name, "synx": synx_name, "ordinal": ord_name},
            "land2025Audit": audit,
            "land2025Objection": obj,
            "theoryLens": lens,
            "xenoglossiaIndex": xeno_idx,
            "soundIndex": sound_idx,
            "sourceUrl": ent["source"]["url"],
            "sourceLocator": ent["source"]["locator"],
        })

    # Add the 5 Syzygy Apex plates (45..49) -> exact 50 images
    syzygy_specs = [
        (9, 0, "Syzygy 9::0 (Plex Apex)", "9 - 0 = 9 (self-returning Plex current)", 8, 8, LAND_2025_OBJECTIONS[0], THEORY_LENSES[5]),
        (8, 1, "Syzygy 8::1 (Torque Surge)", "8 - 1 = 7 (feeds Zone 7; Gate 8 = T(8) = 36 -> 9)", 7, 11, LAND_2025_OBJECTIONS[4], THEORY_LENSES[0]),
        (7, 2, "Syzygy 7::2 (Torque Hold)", "7 - 2 = 5 (feeds Zone 5; Gate 7 = T(7) = 28 -> 1)", 6, 6, LAND_2025_OBJECTIONS[2], THEORY_LENSES[1]),
        (6, 3, "Syzygy 6::3 (Warp Apex)", "6 - 3 = 3 (self-returning Warp; 3<->6 triangular loop)", 5, 14, LAND_2025_OBJECTIONS[5], THEORY_LENSES[2]),
        (5, 4, "Syzygy 5::4 (Katak Sink)", "5 - 4 = 1 (reinforced by Gate 4: T(4)=10 -> 1)", 9, 15, LAND_2025_OBJECTIONS[4], THEORY_LENSES[7]),
    ]
    for offset, (hi, lo, name, desc, xeno_idx, sound_idx, obj, lens) in enumerate(syzygy_specs):
        idx = 45 + offset
        aq_s = calc_cipher(name, AQ_MAP)
        synx_s = calc_cipher(name, SYNX_MAP)
        ord_s = calc_cipher(name, ORD_MAP)
        plates.append({
            "index": idx,
            "plateCode": f"SYZ-{hi}{lo}",
            "kind": "syzygy_apex",
            "image": f"images/entity_{idx:02d}.png",
            "address": f"{hi}::{lo}",
            "zones": [hi, lo],
            "pairAddressValue": hi * 10 + lo,
            "region": region_of(hi),
            "basins": [basin_of(hi), basin_of(lo)],
            "gates": [
                {"zone": hi, "T": triangular(hi), "dest": dr(triangular(hi))},
                {"zone": lo, "T": triangular(lo), "dest": dr(triangular(lo))},
            ],
            "name": name,
            "aliases": [desc],
            "classification": "Nine-Sum Syzygy (Zygonovism)",
            "pitchLabel": f"Δ={hi - lo}",
            "pitchCaution": f"Syzygy current difference {hi}-{lo}={hi-lo}; paired digits sum to 9.",
            "particles": f"{hi}:{zone_map[hi]['particle']} :: {lo}:{zone_map[lo]['particle']}",
            "door": None,
            "decadology": None,
            "currents": [{"relation": "projects_to_zone", "current": str(hi - lo)}],
            "gateRelations": [],
            "rites": [],
            "ciphers": {"aq": aq_s, "synx": synx_s, "ordinal": ord_s},
            "land2025Audit": land_2025_name_audit(name, hi, lo),
            "land2025Objection": obj,
            "theoryLens": lens,
            "xenoglossiaIndex": xeno_idx,
            "soundIndex": sound_idx,
            "sourceUrl": "https://www.ccru.net/declab.htm",
            "sourceLocator": f"Syzygy {hi}::{lo}",
        })

    # Public figures & verified benchmark cipher table
    figures_out = []
    for name, role, group in PUBLIC_FIGURES_SPEC:
        aq = calc_cipher(name, AQ_MAP)
        synx = calc_cipher(name, SYNX_MAP)
        ord_c = calc_cipher(name, ORD_MAP)
        # Deterministic summon index across the 50 plates via exact AQ total mod 50
        target_plate = aq["total"] % 50
        figures_out.append({
            "name": name,
            "role": role,
            "group": group,
            "aq": aq,
            "synx": synx,
            "ordinal": ord_c,
            "summonsPlate": target_plate,
            "summonsName": plates[target_plate]["name"],
            "summonsAddress": plates[target_plate]["address"],
        })

    codex = {
        "title": "0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds",
        "subtitle": "Canonical CCRU Pandemonium (1999) × Nick Land 2025 Revisions × Machine Clairvoyance DDPM",
        "author": "Sam Hoyek",
        "course": "CART 498 · Generative Artificial Intelligence · Fall 2026",
        "counts": {"plates": len(plates), "sounds": len(SOUNDS_16), "xenoglossia": len(xeno_out), "figures": len(figures_out)},
        "zones": raw_zones,
        "objections": LAND_2025_OBJECTIONS,
        "lenses": THEORY_LENSES,
        "xenoglossia": xeno_out,
        "sounds": SOUNDS_16,
        "figures": figures_out,
        "plates": plates,
    }

    OUT_PATH.write_text(json.dumps(codex, indent=2, ensure_ascii=False))
    print(f"Wrote {OUT_PATH} ({len(plates)} plates, {len(SOUNDS_16)} sounds, {len(xeno_out)} phrases, {len(figures_out)} verified figures/benchmarks)")
    # Sanity-check classic Land benchmarks
    for f in figures_out:
        if f["name"] in ("Nick Land", "Gordon Ramsay", "Michael Jackson", "Kurt Cobain", "Tupac Shakur", "Kim Kardashian", "John Cena", "Sasha Grey", "the Cybernetic Culture Research Unit", "the ghost lemurs of madagascar"):
            print(f"  {f['name']:40s} | AQ={f['aq']['total']:4d} (root {f['aq']['root']}) | Synx={f['synx']['total']:5d} -> Plate {f['summonsPlate']:02d} ({f['summonsName']} {f['summonsAddress']})")


if __name__ == "__main__":
    main()

# Step 3: Structured Prompt for 16 Imagined Demon-Language Phrases

To satisfy Assignment 5 Step 3 ("use a pre-trained transformer with a structured prompt to generate 16 phrases in an imagined language") while honoring CCRU primary texts rather than inventing arbitrary fantasy syllables, the structured prompt constrains the LLM to the **ten canonical Zone phonetic particles** transcribed from `Zone0.pdf` through `Zone9.pdf` (page 3) and Bogna Konior's *Dark Forest Theory of Intelligence* (*Machine Decision Is Not Final*, 2025, p. 335).

## Structured System + User Prompt

```text
ROLE: Phonological xenoglossia generator constrained by historical CCRU Decimal Numogram particles.

PHONOLOGICAL INVENTORY (strictly limited to these 10 canonical zone particles):
- Zone 0: eiaoung (unvoiced vowel breath)
- Zone 1: gl
- Zone 2: dt
- Zone 3: zx
- Zone 4: skr
- Zone 5: ktt
- Zone 6: tch
- Zone 7: pb
- Zone 8: mnm
- Zone 9: tn

CONCEPTUAL CONSTRAINTS:
1. Generate exactly 16 short utterances paired to 16 distinct zone pairs across Plex (9::0), Warp (6::3), and Torque (8::1, 7::2, 5::4).
2. Each utterance must use ONLY the consonant clusters of its two assigned zones, broken by glottal apostrophes (') and vowel breaths from Zone 0 (e, i, a, o, u, ng).
3. Treat the language as a Dark Forest signal (Konior / Peter Watts): compressed, opaque, ritual-telemetry register rather than poetic prose.
4. Provide a concise, literal English field-gloss grounded in verified Numogram operations (syzygy differences, triangular gates T(n), Warp-Plex unreachability, Nma hydro-cycle beasts Mur Mur / Oddubb / Katak, Axsys time-lag, and non-final machine decision).
5. Do NOT compute or guess AQ or Synx totals inside the LLM response (per Nick Land's 2025 LLM arithmetic critique); all numeric sums will be computed deterministically in code after generation.

OUTPUT SCHEMA: JSON array of 16 objects: { id, zones: [a, b], particles, utterance, gloss, register }.
```

## Deterministic Post-Verification
After generation, `scripts/build_canonical_data.py` computes exact Alphanumeric Qabbala (`A=10..Z=35`) and Synx (`1260` divisors) totals and digital reductions for every phrase and writes them into `data/codex.json`.

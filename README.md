# `0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds`

**CART 498: Generative Artificial Intelligence (Fall 2026) · Assignment 5 · Sam Hoyek**

This project reframes the fictional GenAI jungle as a canonical CCRU Decimal Numogram bestiary: 45 Pandemonium zone-pair entities (`Mesh-00` to `Mesh-44`) plus 5 Syzygy Apexes (`9::0`, `8::1`, `7::2`, `6::3`, `5::4`) for 50 generated plates. Each folio separates historical 1999 CCRU canon from Nick Land's eight 2025 revisions and connects generative summoning to *Machine Decision Is Not Final* (2025) and *How to Summon AI Demons with LLMs* (2025).

## Training Strategy and Generation

For images (`image-generation.ipynb`), I curated a 338-image corpus in dark-void volumetric optics: 110 nocturnal fauna plates (lemurs, tarsiers, mantises, owls, moths, deep-sea specimens), 14 radiographs and MRIs, 114 thermal/infrared/CRT portraits across 38 historical thinkers and contemporary public figures, and 100 optical CRT Numogram and oscilloscope renders. I trained a 26.62M-parameter unconditional `UNet2DModel` DDPM from scratch at 64x64 on Apple M3 Max MPS (`bfloat16`, `squaredcos_cap_v2`, cosine LR warmup, `EMAModel` warmup `decay=0.995`) for 3,500 steps (~350 epochs), dropping MSE loss from `0.8116` to `0.0181`. Exact 1,000-step ancestral DDPM sampling eliminated leading-timestep DDIM color drift; I sampled 96 candidates and selected the 50 highest-convergence plates into `images/`. Nearest-neighbor L2 checks confirmed latent fusion rather than copying.

For audio (`sound-generation.ipynb`), pre-trained `cvssp/audioldm-s-full-v2` generated 16 varied-duration `.wav` files (`2.8s` to `11.6s`) ordered from quiet room tones to sub-bass collapse. For language (`prompts/language_prompt.md`), a structured transformer prompt constructed 16 xenoglossic phrases strictly from CCRU's ten Zone phonetic particles (`eiaoung, gl, dt, zx, skr, ktt, tch, pb, mnm, tn`). Deterministic JavaScript calculates all AQ, Synx, and Ordinal sums so the LLM never hallucinates arithmetic.

## Quality Improvements

Image clarity would improve at 128x128 with 1,000+ plates, zero terminal SNR (`v_prediction`) to remove dark-mean washout, and Numogram-region conditioning. Audio would improve using 44.1 kHz stereo `Stable Audio Open 1.0`.

## AI Tools Used

- **Google Antigravity / Gemini agent in T3 Code (paid):** Dataset/training scripts, structured xenoglossia, notebooks, and website code.
- **AudioLDM (`cvssp/audioldm-s-full-v2`, free):** 16 audio clips.
- **Custom DDPM (`diffusers`, free):** Trained locally from scratch.

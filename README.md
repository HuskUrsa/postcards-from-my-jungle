# `0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds`

**CART 498: Generative Artificial Intelligence (Fall 2026) · Assignment 5 · Sam Hoyek**

This project reframes the fictional GenAI jungle as an interactive 3D Three.js and custom GLSL Decimal Labyrinth housing 50 diffusion entities: the 45 canonical CCRU Pandemonium zone-pair demons (`Mesh-00` to `Mesh-44`) plus 5 Syzygy Apexes (`9::0`, `8::1`, `7::2`, `6::3`, `5::4`). The register pairs new address-bound names with historical aliases. The [process archive](./index.html?modal=mllab) documents training and links the work to *Machine Decision Is Not Final* (2025) and *How to Summon AI Demons with LLMs* (2025).

## Training Strategy and Generation

For images (`image-generation.ipynb`), I curated 338 depth-graded plates: 110 nocturnal fauna (lemurs, tarsiers, mantises, owls, moths, deep-sea specimens), 14 radiographs and MRIs, 114 thermal/infrared/CRT portraits across 38 historical thinkers and contemporary public figures, and 100 optical CRT Numogram and oscilloscope diagrams. A 26.62M-parameter unconditional `UNet2DModel` DDPM trained from scratch at 64x64 on Apple M3 Max MPS (`bfloat16`, `squaredcos_cap_v2`, cosine warmup, EMA warmup `decay=0.995`) for 3,500 steps (~350 epochs), reducing MSE loss from `0.8116` to `0.0181`. Exact 1,000-step ancestral DDPM sampling eliminated leading-timestep DDIM color drift; 50 converged plates were selected from 96 candidates. Nearest-neighbor L2 checks (`mean 33.77`) confirmed latent fusion rather than copying.

For audio (`sound-generation.ipynb`), pre-trained `cvssp/audioldm-s-full-v2` generated 16 varied-duration `.wav` files (`2.8s` to `11.6s`) modulating the density of the suspended volumes. For language (`prompts/language_prompt.md`), a structured prompt built 16 xenoglossic phrases strictly from CCRU's ten Zone particles (`eiaoung, gl, dt, zx, skr, ktt, tch, pb, mnm, tn`). Deterministic JavaScript computes all AQ, Synx, and Ordinal sums.

## Quality Improvements

Image detail would improve at 128x128 with 1,000+ plates, zero terminal SNR (`v_prediction`), and region conditioning. Audio would improve using 44.1 kHz stereo `Stable Audio Open 1.0`.

## AI Tools Used

Codex built the flooded ward in Blender and Three.js. Enter the ward, walk with WASD, aim at a glow and press E to inspect.

- **Google Antigravity / Gemini agent in T3 Code (paid):** Dataset/training code, structured xenoglossia, notebooks, Three.js/GLSL 3D world, and Motion UI.
- **AudioLDM (`cvssp/audioldm-s-full-v2`, free):** 16 audio clips.
- **Custom DDPM (`diffusers`, free):** Trained locally from scratch.

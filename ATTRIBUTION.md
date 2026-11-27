# Sources, Datasets, Models, and Attributions

This file accompanies `README.md` for CART 498 (Generative Artificial Intelligence, Fall 2026, Concordia University) to document every primary text, mathematical cipher, model checkpoint, and image source used in `0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds`.

## 1. Primary Texts and Canonical Data
- **CCRU (1999).** *Decimal Numogram*, *Pandemonium*, *The Zones* (`Zone0` to `Zone9`), *Axsys-Crash*, and *Between and Beneath the Net* (`mesh.htm`). Archival mirrors: `ccru.net` / `ccru-ii.neocities.org`. Entity catalogue metadata and canonical diagram geometry adapted from Sam Hoyek's local `numogram-instrument` reference records.
- **Nick Land (2025).** Two long-form interviews on *The Dangerous Maybe* (`URWFdmLRt0U` and `rTTiYO2IQqg`), documenting eight revisions and objections kept explicitly separate from the 1999 CCRU canon.
- **Benjamin H. Bratton, Anna Greenspan, Amy Ireland, and Bogna Konior, eds. (2025).** *Machine Decision Is Not Final: China and the History and Future of AI* (Urbanomic / MIT Press), specifically essays by Iris Long (p. 196), Gabriele de Seta (p. 153), Bogna Konior (p. 335), and Reza Negarestani (p. 294).
- **Jordan McKinney (2025).** *How to Summon AI Demons with LLMs...* (YouTube `kCAcQt5-rL8`).
- **Gruppo di Nun (2021).** *Revolutionary Demonology*, and Sam Hoyek's Outsideness / *Fear of the Outside* / *Filled to the Brim* notes.
- **Luís Gonçalves (2023 onward).** Modern Synx cipher (36 divisors of 1260), credited and kept strictly separate from Alphanumeric Qabbala (AQ) and English Ordinal.

## 2. Generative Models
- **Image Diffusion (trained from scratch):** Unconditional `UNet2DModel` (`diffusers`, 26.62M parameters, `DDPMScheduler` with `squaredcos_cap_v2`, `EMAModel` with warmup), adapted from the CART 498 course notebook and trained locally on Apple Silicon M3 Max MPS.
- **Audio Diffusion (pre-trained):** `cvssp/audioldm-s-full-v2` (`diffusers.AudioLDMPipeline`, MIT/CC-BY-NC research checkpoint) generating 16 varied-duration clips (`2.8s` to `11.6s`).
- **Language Generation (structured prompt):** Pre-trained transformer prompted with the ten canonical CCRU Zone phonetic particles (`prompts/language_prompt.md`); all AQ/Synx sums verified deterministically in Python/JavaScript.

## 3. Training Image Corpus (338 Curated Plates)
- **Nocturnal fauna (110 plates)** and **radiographs/scans (14 plates):** Openverse CC/PD API (Flickr, Wikimedia, Smithsonian, Rawpixel contributors; CC0/CC-BY/CC-PDM/CC-BY-SA).
- **Historical thinkers, CCRU circle, and contemporary public figures (114 plates from 38 figures):** Wikipedia REST Page Summary portraits and Openverse CC portraits, transformed through volumetric dark-field thermal, infrared, and CRT optics solely for non-commercial educational machine-learning research.
- **Optical CRT diagrams (100 plates):** Procedurally rendered original works (CC0) using canonical CCRU Decimal Numogram coordinates, Lissajous oscilloscopes, and six-line hexagram radar grids.

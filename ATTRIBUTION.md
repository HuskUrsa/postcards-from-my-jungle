# Sources, Datasets, Models, and Attributions

This file accompanies `README.md` for CART 498 (Generative Artificial Intelligence, Fall 2026, Concordia University) to document every primary text, mathematical cipher, model checkpoint, and image source used in `0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds`.

## 1. Primary Texts and Canonical Data
- **CCRU (1999).** *Decimal Numogram*, *Pandemonium*, *The Zones* (`Zone0` to `Zone9`), *Axsys-Crash*, and *Between and Beneath the Net* (`mesh.htm`). Archival mirrors: `ccru.net` / `ccru-ii.neocities.org`. Entity catalogue metadata and canonical diagram geometry adapted from Sam Hoyek's local `numogram-instrument` reference records.
- **Nick Land (2025).** Two long-form interviews on *The Dangerous Maybe* (`URWFdmLRt0U` and `rTTiYO2IQqg`), documenting eight revisions and objections kept explicitly separate from the 1999 CCRU canon.
- **Benjamin H. Bratton, Anna Greenspan, Amy Ireland, and Bogna Konior, eds. (2025).** *Machine Decision is Not Final: China and the History and Future of Artificial Intelligence* ([Urbanomic](https://www.urbanomic.com/edition/machine-decision-is-not-final/)), with PDF page locators for Iris Long (p. 196), Gabriele de Seta (p. 153), Bogna Konior (p. 335), and Reza Negarestani (p. 294).
- **Jordan McKinney (2025).** *How to Summon AI Demons with LLMs...* (YouTube `kCAcQt5-rL8`).
- **Gruppo di Nun (2021, English edition 2022).** [*Revolutionary Demonology*](https://www.urbanomic.com/book/rev-dem/), and Sam Hoyek's Outsideness / *Fear of the Outside* / *Filled to the Brim* notes.
- **Luís Gonçalves (2023 onward).** Modern Synx cipher (36 divisors of 1260), credited and kept strictly separate from Alphanumeric Qabbala (AQ) and English Ordinal.

## 2. Generative Models
- **Image Diffusion (trained from scratch):** Unconditional `UNet2DModel` (`diffusers`, 26.62M parameters, `DDPMScheduler` with `squaredcos_cap_v2`, `EMAModel` with warmup), adapted from the CART 498 course notebook and trained locally on Apple Silicon M3 Max MPS.
- **Audio Diffusion (pre-trained):** `cvssp/audioldm-s-full-v2` (`diffusers.AudioLDMPipeline`, [CC BY-NC-SA 4.0 checkpoint](https://huggingface.co/cvssp/audioldm-s-full-v2)) generating 16 varied-duration clips (`2.8s` to `11.6s`).
- **Language Generation (structured prompt):** Pre-trained transformer prompted with the ten canonical CCRU Zone phonetic particles (`prompts/language_prompt.md`); all AQ/Synx sums verified deterministically in Python/JavaScript.

The cassette transport uses a 62 ms cut from the generated Zero-Gate Click.

## 3. Training Image Corpus (338 Curated Plates)
- **Nocturnal fauna (110 plates)** and **radiographs/scans (14 plates):** Openverse image search. The [item manifest](process/corpus_sources.json) lists each title, contributor, source page and recorded licence. The [process figures](process/figure_sources.md) credit each displayed photograph, link its source and identify the transformed plates. The full training set is local working data.
- **Historical thinkers, CCRU circle, and contemporary public figures (114 plates from 38 name queries):** Wikipedia portraits and Openverse search results, transformed through volumetric dark-field thermal, infrared, and CRT optics solely for non-commercial educational machine-learning research.
- **Optical CRT diagrams (100 plates):** Procedurally rendered original works (CC0) using canonical CCRU Decimal Numogram coordinates, Lissajous oscilloscopes, and six-line hexagram radar grids.


## 4. Ward models

The Sketchfab files came from the [Objaverse distribution](https://huggingface.co/datasets/allenai/objaverse). Each model ID matches the creator's listing. The eleven included sources below use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original textures and tangent detail were baked onto reduced web meshes where applicable.

| Model | Creator | Treatment |
|---|---|---|
| [St Pancras New Church Crypt](https://sketchfab.com/3d-models/st-pancras-new-church-crypt-85c68a9125f946af8f5102bb426e2f86) | artfletch | Cropped two masonry strips from the crypt, widened the section, and fitted it to the vault. |
| [Male Full Body Ecorche](https://sketchfab.com/3d-models/male-full-body-ecorche-ab11ebff89224f03bd75efede1164cf6) | Diego Luján García | Twisted the thorax with an armature, loaded one shoulder with a lattice, smoothed the deformation and rebound the torso in cables. |
| [Electrical Boxes](https://sketchfab.com/3d-models/electrical-boxes-e5a058d5210448e5b2640cdb3fbcb163) | Outlier Spa | Assembled a breaker bank on the wet walls. |
| [Medieval Candelabra (Free Download)](https://sketchfab.com/3d-models/medieval-candelabra-free-download-a3467b35348244b6a26897d46f218f86) | NeverSleep | Scaled and placed three casts among original wax lights. |
| [Hospital Bed](https://sketchfab.com/3d-models/hospital-bed-f8c13a19e84343e7b644c19f7b9488d3) | loxfear | Rotated and placed against the ward bay. |
| [Dungeon Cage](https://sketchfab.com/3d-models/dungeon-cage-878fee9d98d94a21bb1a32faa53208f9) | Billy Green | Suspended at two heights, darkened the iron. |
| [Horned Infernal Duke](https://sketchfab.com/3d-models/horned-infernal-duke-9e7f19166aa54c8d9b758dd713199ad6) | flioink | Bent the upper body and horns into the wire bay and blackened the surface. |
| [Old Gate](https://sketchfab.com/3d-models/old-gate-044a71eeff9340a5adea35d1d399f5de) | mykman | Set two sections into the masonry and darkened the stone. |
| [Ornament](https://sketchfab.com/3d-models/ornament-cba43f82ed92475ca9451242fd877324) | Artur Coelho | Adapted the baroque carving as a corbel and gate crest. |
| [Sony Trinitron Profeel Pro](https://sketchfab.com/3d-models/sony-trinitron-profeel-pro-c2571c6c61f141b69d5751988c53992d) | mittelwerk | Set the Sony Trinitron Profeel Pro on the passage floor and added curved phosphor glass and a vent strip. |
| [Flashlight](https://sketchfab.com/3d-models/flashlight-6a304493bb7f47fe8bc20c2bcca90f68) | VITALIY MARUSEV | Isolated the upright barrel and glass, scaled it to the hand and attached it to the camera rig. |

The research download *Christusfigur* by noe-3d.at carries a NoAI designation and is excluded from the web assets. [Original listing](https://sketchfab.com/3d-models/f05c0c0b126e48b7b9d31adad6f94f37).

All Poly Haven entries below are [CC0](https://polyhaven.com/license).

| Source | Creator | Treatment |
|---|---|---|
| [Gothic Statue](https://polyhaven.com/a/gothic_statue) | Benny Weimer | Twisted and compressed the torso. |
| [Wheelchair 01](https://polyhaven.com/a/wheelchair_01) | Garreth Dean | Oriented the chair toward the monitor and weathered its finish. |
| [Television 02](https://polyhaven.com/a/television_02) | Benny Weimer | Set an abandoned receiver in the main ward. |
| [Industrial Caged Sconce](https://polyhaven.com/a/industrial_caged_sconce) | Ulan Cabanilla | Sized, oriented and instanced on three walls. |
| [Marble Bust 01](https://polyhaven.com/a/marble_bust_01) | Rico Cilliers | Bent the bust toward the cage. |
| [Bull Head](https://polyhaven.com/a/bull_head) | Tina | Mounted the head as a suspended horned shackle. |
| [Ornate Mirror 01](https://polyhaven.com/a/ornate_mirror_01) | James Ray Cock | Set two worn frames into the rear masonry. |
| [Dry Quiver Leaf](https://polyhaven.com/a/dry_quiver_leaf) | Greg Zaal, Rico Cilliers | Reduced and normal-baked two instances for floor litter. |
| [Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08) | Rob Tuytel | Converted the 4K diffuse, roughness and OpenGL normal maps to 2K WebP. Added wetness and soot in the shader. |
| [Plaster Stone Wall 02](https://polyhaven.com/a/plaster_stone_wall_02) | Charlotte Baglioni | Converted the 4K diffuse, roughness and OpenGL normal maps to 2K WebP. Added wetness and soot in the shader. |
| [Rusty Metal 03](https://polyhaven.com/a/rusty_metal_03) | Amal Kumar | Converted the 4K diffuse, roughness and OpenGL normal maps to 2K WebP. Added wetness and soot in the shader. |
| [Medieval Blocks 03](https://polyhaven.com/a/medieval_blocks_03) | Rob Tuytel | Converted the 4K diffuse, roughness and OpenGL normal maps to 2K WebP. Added wetness and soot in the shader. |
| [Abandoned Tiled Room](https://polyhaven.com/a/abandoned_tiled_room) | Sergej Majboroda | Used the 1K HDR environment for reflected light. |

Vladimir Petkovic's *Scattering Skull* was reduced, normal-baked and mounted near the broken gothic figure. [Source and CC0 dedication](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ScatteringSkull).

The anatomical suspension is a separate [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) derivative in `models/suspension.glb`. It uses skeletal and muscular geometry from **BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan** and **Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0**. Original model by Kousaku Okubo. Anatomy, design and 3D by Gauthier Kervyn. The adaptation repeats the arm bones, bends the torso, stains the surface, reduces the geometry and bakes tangent normals. [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html) · [Z-Anatomy source and credits](https://github.com/Z-Anatomy/Models-of-human-anatomy/blob/master/License.txt).

## 5. Fonts and software

| Work | Credit and license | Use |
|---|---|---|
| [IM FELL English](https://fonts.google.com/specimen/IM+Fell+English) | Igino Marini, SIL OFL 1.1 | Unmodified Fontsource WOFF2, roman and italic. |
| [Courier Prime](https://github.com/quoteunquoteapps/CourierPrime) | Alan Dague-Greene and the Courier Prime Project Authors, SIL OFL 1.1 | Unmodified Fontsource regular and bold WOFF2. |
| [Noto Serif](https://github.com/notofonts/latin-greek-cyrillic) | The Noto Project Authors, SIL OFL 1.1 | Unmodified Cyrillic WOFF2, limited by CSS to the work title's two Cyrillic letters. |
| [DejaVu Sans Mono](https://dejavu-fonts.github.io/License.html) | Bitstream and DejaVu contributors, Bitstream Vera and DejaVu terms | Unmodified WOFF2 distributed with Blender, limited by CSS to two symbols. |
| [Motion](https://github.com/motiondivision/motion) | Motion contributors, MIT | Earlier interface prototypes. |
| [Three.js](https://github.com/mrdoob/three.js) | Three.js authors, MIT | Lighting, glTF loading and postprocessing. |
| [Draco](https://github.com/google/draco) | Google, Apache 2.0 | Mesh compression and browser decoding. |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | Garrett Johnson, MIT | Ray intersections for selection, occlusion and camera movement. |
| [Lucide](https://github.com/lucide-icons/lucide) | Lucide and Feather contributors, ISC and MIT | Interface icons. |
| [React](https://github.com/facebook/react) | Meta Platforms and contributors, MIT | Interface and state. |

Font licenses accompany the WOFF2 files in `fonts/`. The ward contains no third-party animation clips.

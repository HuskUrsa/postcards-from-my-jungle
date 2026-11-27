# The flooded ward

The interactive bestiary *0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds* opens at eye height in a crypt. Katak hangs in front of a caged anatomical figure. A few steps sideways change which wire crosses its face. The three viewpoints are the ward, a breach beside the mesh, and the wheelchair passage.

## Geometry and light

A section of the St Pancras crypt meets a barrel vault and corroded conduit. The Hungarian gate and Portuguese ornament sit partly inside the masonry. The six-armed anatomical study hangs by several points. The stone floor uses one uniform scale for both horizontal coordinates of the source Numogram. Each current has a directional incision. The Zero Gate stays dark. Two independently unwrapped 2048-pixel atlases carry indirect Cycles lighting for the ward and the passage.

The moving torch casts a direct shadow. The static room reflection and a planar reflection in the standing water pick up the green CRT and amber flames. The mist resolves against the room depth at each pixel. Source colours stay in a 50-layer sRGB texture. A fixed specimen coordinate system preserves its orientation when the visitor turns.

## Type and controls

IM FELL English sets the specimen name and its utterance. The name has a selectable first impression and a displaced second impression. Courier Prime sets tape, coordinate and audit figures. Restricted Noto Serif and DejaVu Sans Mono faces supply the Cyrillic and symbol glyphs. The red square and projected leader mark a selectable encounter. The dossier shades the right side on desktop and the lower portion on mobile.

Drag to look. WASD moves through the ward and Q/E changes height. Keys 1, 2 and 3 select the three views. The arrow keys turn plates. Space plays the selected recording. G opens the contact sheet, L shows the training evidence, and ? opens the field guide. Slash places the summoning phrase over the existing view. Escape closes the reading surface.

## Local build and artwork

Run `npm ci` and `npm run build`. Serve the repository root with `python3 -m http.server`. The root also contains the unmodified course media and codex used by the bundle.

The checked-in web assets are sufficient to run the work. For a new bake, install Pillow and Shapely 2.1 or newer in the local Python environment at `.venv`. Run `python scripts/fetch_ward_assets.py` and `python scripts/fetch_ward_scans.py`. In Blender run `build_held_torch.py`, `prepare_ward_scans.py`, `build_ward_anatomy.py`, and finally `build_ward_blender.py` as background Python scripts from the project root. Raw files and the comparison Cycles render live in the ignored `blender_assets` directory. The verification captures live in `.impeccable/ward-verification`.

To repeat the browser checks, serve the repository root on `127.0.0.1:8194`, set `CHROMIUM_PATH` to a local Chromium executable, and run `node scripts/verify_ward.mjs`. It captures six views at each size and three angles of Katak with halation disabled.

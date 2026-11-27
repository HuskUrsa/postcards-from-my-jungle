# The flooded ward

The interactive bestiary *0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds* opens at eye height in a crypt. Eaka, previously known as Katak, hangs in front of a caged anatomical figure. A few steps sideways change which wire crosses its face. The three viewpoints are the ward, a breach beside the mesh, and the wheelchair passage.

## Geometry and light

A section of the St Pancras crypt meets a barrel vault and corroded conduit. The Hungarian gate and Portuguese ornament sit partly inside the masonry. The six-armed anatomical study hangs by several points. The stone floor uses one uniform scale for both horizontal coordinates of the source Numogram. Each current has a directional incision. The Zero Gate stays dark. Two independently unwrapped 2048-pixel atlases carry indirect Cycles lighting for the ward and the passage.

The moving torch casts a direct shadow. The static room reflection and a planar reflection in the standing water pick up the green CRT and amber flames. The mist resolves against the room depth at each pixel. Source colours stay in a 50-layer sRGB texture. A fixed specimen coordinate system preserves its orientation when the visitor turns.

## Type and controls

IM FELL English sets names and field notes. Courier Prime sets addresses and tape labels. The field kit holds the register, summoner, instruments and room shortcuts. Inspection holds the creature on its wire beside its name, former name, utterance and tape. Raise the exposure to see the full photograph. Its transport pages through all fifty negatives. Source record opens the historical matrix, the ward inscription, dated marginalia and the reading room. The reading room and the field kit lead to the exposure laboratory.

Enter the ward to capture the mouse. Walk with WASD and move the mouse to look. Aim at an orb until its skin brightens, then click or press E. On touchscreens, move with the left thumb, look with the right, and tap an orb to inspect it. G opens the register, slash opens the summoner, M unfolds the ten-zone floor diagram, and Tab opens the field kit. Only physical contact marks a well as visited. A current needs both poles. A gate needs its own well. All five currents and nine nonzero gates can be traced on the floor. The three number keys select the ward, breach and corridor. The register looks up both current and historical names.

Walking tests a body capsule against the room meshes. Each plate has an inspection position on the same walkable floor as the entrance. The hand lamp casts a moving shadow and the standing water updates its reflection with the camera.

## Local build and artwork

Run `npm ci` and `npm run build`. Serve the repository root with `python3 -m http.server`. The root also contains the unmodified course media and codex used by the bundle.

The checked-in web assets are sufficient to run the work. For a new bake, install Pillow and Shapely 2.1 or newer in the local Python environment at `.venv`. Run `python scripts/fetch_ward_assets.py` and `python scripts/fetch_ward_scans.py`. In Blender run `build_held_torch.py`, `prepare_ward_scans.py`, `build_ward_anatomy.py`, and finally `build_ward_blender.py` as background Python scripts from the project root. Raw files and the comparison Cycles render live in the ignored `blender_assets` directory. The verification captures live in `.impeccable/ward-verification`.

To repeat the playtest, serve the root on `127.0.0.1:8194` and run `node scripts/verify_ward.mjs`. The script checks the desktop and touch interfaces and saves captures in `.impeccable/ward-v5-playtest`. For the geometry check, start Vite with `npm run dev` and run `node scripts/verify_ward_routes.mjs`. Set `CHROMIUM_PATH` to a local Chromium executable when needed. The route check walks outward from the entrance, checks the three passages and tests a sightline to each body. It also tests access to the ten wells, register and CRT.

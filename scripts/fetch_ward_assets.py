"""Fetch credited CC0 sources and produce web-resolution PBR derivatives."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json, subprocess
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "blender_assets/polyhaven"
MODELS = [
    "gothic_statue",
    "wheelchair_01",
    "television_02",
    "industrial_caged_sconce",
    "marble_bust_01",
    "bull_head",
    "ornate_mirror_01",
    "dry_quiver_leaf",
]
SURFACES = [
    "plaster_stone_wall_02",
    "cobblestone_floor_08",
    "rusty_metal_03",
    "medieval_blocks_03",
]


def download(url, path):
    path.parent.mkdir(exist_ok=True, parents=True)
    if not path.exists():
        tmp = path.with_suffix(path.suffix + ".part")
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "3",
                "-A",
                "CART498 local studio build",
                url,
                "-o",
                str(tmp),
            ],
            check=True,
        )
        tmp.replace(path)


def fetch(name):
    base = RAW / name
    download("https://api.polyhaven.com/files/" + name, base / "files.json")
    download("https://api.polyhaven.com/info/" + name, base / "info.json")
    files = json.loads((base / "files.json").read_text())
    if name in MODELS:
        entry = files["gltf"]["1k"]["gltf"]
        download(entry["url"], base / "source.gltf")
        for path, item in entry["include"].items():
            download(item["url"], base / path)
    else:
        for key in ("Diffuse", "nor_gl", "Rough"):
            item = files[key]["4k"]["jpg"]
            path = base / (key + ".jpg")
            download(item["url"], path)
            im = Image.open(path)
            im.thumbnail((2048, 2048))
            im.save(ROOT / "public/textures" / f"{name}-{key}.webp", quality=89)
    print(name, flush=True)


if __name__ == "__main__":
    list(ThreadPoolExecutor(5).map(fetch, MODELS + SURFACES))
    import zipfile

    download("https://api.polyhaven.com/files/abandoned_tiled_room", RAW / "hdri.json")
    download(
        "https://api.polyhaven.com/info/abandoned_tiled_room", RAW / "hdri-info.json"
    )
    download(
        json.loads((RAW / "hdri.json").read_text())["hdri"]["1k"]["hdr"]["url"],
        ROOT / "public/textures/abandoned_tiled_room.hdr",
    )
    download(
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ScatteringSkull/glTF-Binary/ScatteringSkull.glb",
        RAW.parent / "skull.glb",
    )
    anatomy = RAW.parent / "anatomy"
    archive = anatomy / "Z-Anatomy.zip"
    download(
        "https://raw.githubusercontent.com/Z-Anatomy/Models-of-human-anatomy/master/Z-Anatomy.zip",
        archive,
    )
    if not (anatomy / "Z-Anatomy/Startup.blend").exists():
        with zipfile.ZipFile(archive) as z:
            z.extract("Z-Anatomy/Startup.blend", anatomy)

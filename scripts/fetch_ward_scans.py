"""Fetch CC-licensed Sketchfab geometry from the public Objaverse distribution."""

import json, gzip, subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

root = Path(__file__).resolve().parents[1]
dest = root / "blender_assets/sketchfab"
dest.mkdir(parents=True, exist_ok=True)
items = {
    "st_pancras_crypt": "85c68a9125f946af8f5102bb426e2f86",
    "electrical_boxes": "e5a058d5210448e5b2640cdb3fbcb163",
    "male_ecorche": "ab11ebff89224f03bd75efede1164cf6",
    "medieval_candelabra": "a3467b35348244b6a26897d46f218f86",
    "hospital_bed": "f8c13a19e84343e7b644c19f7b9488d3",
    "horned_infernal_duke": "9e7f19166aa54c8d9b758dd713199ad6",
}
items.update(
    {
        "torch": "6a304493bb7f47fe8bc20c2bcca90f68",
        "old_gate": "044a71eeff9340a5adea35d1d399f5de",
        "ornament": "cba43f82ed92475ca9451242fd877324",
        "dungeon_cage": "878fee9d98d94a21bb1a32faa53208f9",
        "trinitron": "c2571c6c61f141b69d5751988c53992d",
    }
)
base = "https://huggingface.co/datasets/allenai/objaverse/resolve/main/"


def get(url, p):
    if not p.exists():
        subprocess.run(
            ["curl", "-fsSL", "--retry", "3", url, "-o", str(p) + ".part"], check=True
        )
        Path(str(p) + ".part").replace(p)


get(base + "object-paths.json.gz", dest / "object-paths.json.gz")
mapping = json.load(gzip.open(dest / "object-paths.json.gz"))


def fetch(item):
    name, uid = item
    get("https://api.sketchfab.com/v3/models/" + uid, dest / (name + ".json"))
    data = json.load(open(dest / (name + ".json")))
    assert not any(t["name"].casefold() == "noai" for t in data["tags"]), name
    assert data["license"]["slug"] in ["by", "by-nc"] and data["isDownloadable"], name
    get(base + mapping[uid], dest / (name + ".glb"))
    print(name, (dest / (name + ".glb")).stat().st_size, flush=True)


list(ThreadPoolExecutor(4).map(fetch, items.items()))

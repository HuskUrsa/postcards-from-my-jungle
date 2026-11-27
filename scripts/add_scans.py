#!/usr/bin/env python3
"""Top up Pillar 2 (radiographs, X-rays, MRI, skeletons & SEM micrographs) cleanly so all 4 pillars are balanced."""
import json
import random
from pathlib import Path
from PIL import Image
import sys
sys.path.insert(0, str(Path(__file__).parent))
import build_dataset as bd

OUT_DIR = bd.OUT_DIR
IMG_DIR = bd.IMG_DIR

EXTRA_SCAN_QUERIES = [
    ("xray", "x-ray", 25),
    ("radiograph", "radiograph", 22),
    ("mri", "mri brain", 20),
    ("skeleton", "animal skull skeleton", 22),
    ("micrograph", "electron microscope", 25),
    ("insect_micro", "insect microscope", 20),
]

def main():
    manifest = json.loads((OUT_DIR / "dataset_sources.json").read_text())
    seen = {m.get("source_url") for m in manifest}
    idx = len(manifest)
    added = 0

    for tag, q, lim in EXTRA_SCAN_QUERIES:
        hits = bd.fetch_openverse(q, page_size=lim + 8)
        got = 0
        for h in hits:
            if got >= lim or h["source_url"] in seen:
                continue
            seen.add(h["source_url"])
            img = bd.safe_download(h["thumb_url"], f"extra_scan_{tag}_{idx}", delay=0.12)
            if img is None:
                continue
            sq = bd.center_square_crop(img, 256)
            out = bd.grade_radiograph_depth(sq) if added % 4 != 0 else bd.grade_thermal_clairvoyance(sq)
            if added % 4 == 0:
                out = bd.overlay_subtle_reticle(out, idx)
            fname = f"corp_{idx:04d}_scan_{tag}.png"
            out.save(IMG_DIR / fname)
            manifest.append({
                "file": fname, "pillar": "radiograph_sem", "tag": tag,
                "title": h["title"], "artist": h["artist"], "license": h["license"], "source_url": h["source_url"]
            })
            idx += 1
            added += 1
            got += 1
            if added >= 86:
                break
        if added >= 86:
            break

    (OUT_DIR / "dataset_sources.json").write_text(json.dumps(manifest, indent=2))
    # Rebuild contact sheet across all 4 pillars
    rng = random.Random(498)
    pillars = ["fauna", "radiograph_sem", "public_figure", "optical_diagram"]
    picked = []
    for p in pillars:
        rows = [m for m in manifest if m["pillar"] == p]
        rng.shuffle(rows)
        picked.extend(rows[:12])
    sheet = Image.new("RGB", (8 * 128, 6 * 128), (5, 5, 6))
    for k, m in enumerate(picked[:48]):
        im = Image.open(IMG_DIR / m["file"]).resize((128, 128), Image.Resampling.LANCZOS)
        sheet.paste(im, ((k % 8) * 128, (k // 8) * 128))
    sheet.save(OUT_DIR / "corpus_contact_sheet.jpg", quality=92)
    counts = {p: sum(1 for m in manifest if m["pillar"] == p) for p in pillars}
    print(f"Added {added} scan plates! New total: {len(manifest)} | Breakdown: {counts}")

if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Curate a depth-rich B+C hybrid (no flat Xerox) training dataset (~480-540 square images)
for CART 498 Assignment 5: 0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds.

Four pillars unified into a dark-void volumetric optical/imaging register:
  1. Nocturnal & uncanny fauna (lemurs, aye-ayes, tarsiers, mantises, owls, moths, bats, deep-sea, foxes)
  2. Real radiographs, X-rays & SEM insect micrographs
  3. Historical thinkers, CCRU circle & Sam's named contemporary public figures (depth-graded thermal / IR / CRT)
  4. Optical CRT canonical CCRU Decimal Numograms (exact geometry from numogram-instrument), radar reticles & oscilloscopes

Sources: Openverse CC/PD API + Wikipedia REST Page Summary API + polite throttled Wikimedia Commons.
Every downloaded image is logged with title, author, license, and URL in dataset_curated/dataset_sources.json.
"""

import io
import json
import math
import random
import re
import time
from pathlib import Path
from urllib.parse import quote, urlencode

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path("/Users/samhoyek/Desktop/studio_local/08.university/postcards-from-my-jungle")
OUT_DIR = ROOT / "dataset_curated"
IMG_DIR = OUT_DIR / "train"
CACHE_DIR = ROOT / "dataset_raw"
IMG_DIR.mkdir(parents=True, exist_ok=True)
CACHE_DIR.mkdir(parents=True, exist_ok=True)

SESSION = requests.Session()
SESSION.headers.update({
    "User-Agent": "ConcordiaCART498AcademicBot/1.0 (https://concordia.ca; samhoyek05@gmail.com)"
})

rng = random.Random(498)
np_rng = np.random.default_rng(498)

# Exact canonical Decimal Numogram coordinates from numogram-instrument/src/geometry.ts
CANON_DIAGRAM = {
    3: (220, 160), 6: (350, 160),
    2: (467, 320), 7: (534, 408),
    5: (128, 390), 4: (67, 468),
    1: (287, 657), 8: (287, 761),
    9: (287, 914), 0: (287, 1020),
}
CANON_GATE_ROUTES = {
    0: [(249,1040),(183,1038),(170,1010),(187,984),(241,998)],
    1: [(260,626),(263,578),(295,557),(328,589),(315,626)],
    2: [(427,319),(307,310),(231,279),(203,252),(202,199)],
    3: [(223,120),(253,100),(285,94),(315,103),(340,120)],
    4: [(68,510),(100,576),(151,622),(193,642),(246,654)],
    5: [(121,348),(120,260),(162,146),(244,53),(326,20),(374,46),(389,86),(376,119)],
    6: [(365,200),(340,237),(282,252),(240,230),(221,202)],
    7: [(515,447),(465,514),(415,560),(372,594),(321,627)],
    8: [(323,771),(353,792),(374,836),(359,881),(327,907)],
    9: [(247,914),(204,902),(193,877),(219,852),(262,877)],
}
CANON_CURRENT_ROUTES = {
    6: [(285,160),(319,191),(297,216),(263,207),(247,171)],
    7: [(500,365),(424,383),(295,386),(184,390)],
    5: [(98,430),(148,487),(196,566),(253,627)],
    8: [(287,709),(361,656),(448,565),(515,490),(535,457)],
    9: [(287,967),(340,973),(365,955),(355,929),(330,918)],
}


# ---------------------------------------------------------------------------
# Fetchers (Openverse + Wikipedia REST Summary + polite Wikimedia download)
# ---------------------------------------------------------------------------

def safe_download(url: str, cache_key: str, delay: float = 0.25) -> Image.Image | None:
    safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", cache_key)[:120] + ".jpg"
    cpath = CACHE_DIR / safe_name
    if cpath.exists():
        try:
            return Image.open(cpath).convert("RGB")
        except Exception:
            pass
    for attempt in range(3):
        try:
            time.sleep(delay)
            r = SESSION.get(url, timeout=20)
            if r.status_code == 429:
                wait = 2.0 * (attempt + 1)
                time.sleep(wait)
                continue
            r.raise_for_status()
            img = Image.open(io.BytesIO(r.content)).convert("RGB")
            if min(img.size) < 120:
                return None
            img.save(cpath, quality=92)
            return img
        except Exception:
            time.sleep(0.5)
    return None


def fetch_openverse(query: str, page_size: int = 20) -> list[dict]:
    """Openverse public API (CC/PD images from Flickr, Wikimedia, Smithsonian, Rawpixel, etc.)."""
    params = {"q": query, "page_size": page_size, "mature": "false"}
    url = "https://api.openverse.org/v1/images/?" + urlencode(params)
    try:
        r = SESSION.get(url, timeout=20)
        if r.status_code != 200:
            return []
        data = r.json()
    except Exception:
        return []
    out = []
    for item in data.get("results", []):
        thumb = item.get("thumbnail") or item.get("url")
        if not thumb:
            continue
        out.append({
            "title": item.get("title") or query,
            "thumb_url": thumb,
            "source_url": item.get("foreign_landing_url") or item.get("url") or thumb,
            "license": f"CC-{item.get('license','')}".upper(),
            "artist": (item.get("creator") or "Openverse contributor")[:100],
            "provider": item.get("provider", "openverse"),
        })
    return out


def fetch_wikipedia_portrait(page_title: str) -> dict | None:
    """Fetch canonical portrait thumbnail via Wikipedia REST Page Summary API."""
    url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{quote(page_title.replace(' ', '_'))}"
    try:
        time.sleep(0.15)
        r = SESSION.get(url, timeout=15)
        if r.status_code != 200:
            return None
        d = r.json()
        thumb = (d.get("thumbnail") or {}).get("source") or (d.get("originalimage") or {}).get("source")
        if not thumb:
            return None
        # Request 400px thumb cleanly if it's a Wikimedia thumb URL
        thumb = re.sub(r"/\d+px-", "/400px-", thumb)
        return {
            "title": d.get("title", page_title),
            "thumb_url": thumb,
            "source_url": (d.get("content_urls") or {}).get("desktop", {}).get("page", url),
            "license": "Wikipedia / Wikimedia Commons",
            "artist": "Wikipedia summary portrait",
            "provider": "wikipedia",
        }
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Depth-rich optical / imaging modality transforms (C aesthetic, NO flat Xerox)
# ---------------------------------------------------------------------------

def center_square_crop(img: Image.Image, size: int = 256, bias_top: float = 0.0, zoom: float = 1.0) -> Image.Image:
    w, h = img.size
    m = int(min(w, h) / zoom)
    m = max(64, min(m, min(w, h)))
    left = (w - m) // 2
    top = int((h - m) * (0.5 - bias_top))
    top = max(0, min(h - m, top))
    return img.crop((left, top, left + m, top + m)).resize((size, size), Image.Resampling.LANCZOS)


def radial_void_mask(size: int, inner: float = 0.40, outer: float = 0.96, power: float = 1.8) -> np.ndarray:
    y, x = np.ogrid[-1:1:complex(size), -1:1:complex(size)]
    r = np.sqrt(x * x + y * y)
    m = np.clip((outer - r) / max(outer - inner, 1e-5), 0.0, 1.0) ** power
    return m[..., None]


def add_optical_grain(arr: np.ndarray, strength: float = 5.0) -> np.ndarray:
    noise = np_rng.normal(0.0, strength, arr.shape)
    return np.clip(arr + noise, 0, 255)


def grade_infrared_trailcam(img: Image.Image) -> Image.Image:
    gray = np.asarray(ImageOps.autocontrast(img.convert("L"), cutoff=2), dtype=np.float32) / 255.0
    lum = np.clip((gray ** 1.25) * 1.14, 0.0, 1.0)
    r = np.clip(lum * 238 + (lum ** 2.2) * 28 + 10 * (lum > 0.12), 0, 255)
    g = np.clip((lum ** 1.12) * 218, 0, 255)
    b = np.clip((lum ** 1.18) * 212, 0, 255)
    rgb = np.stack([r, g, b], axis=-1)
    rgb *= radial_void_mask(rgb.shape[0], inner=0.38, outer=0.98, power=1.7)
    rgb = add_optical_grain(rgb, 5.0)
    out = Image.fromarray(rgb.astype(np.uint8))
    glow = out.filter(ImageFilter.GaussianBlur(radius=2.2))
    arr = np.clip(np.asarray(out, dtype=np.float32) * 0.88 + np.asarray(glow, dtype=np.float32) * 0.28, 0, 255)
    return Image.fromarray(arr.astype(np.uint8))


def grade_thermal_clairvoyance(img: Image.Image) -> Image.Image:
    gray = np.asarray(ImageOps.autocontrast(img.convert("L"), cutoff=3), dtype=np.float32) / 255.0
    soft = np.asarray(
        Image.fromarray((gray * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=0.8)),
        dtype=np.float32,
    ) / 255.0
    t = np.clip(soft ** 1.15, 0.0, 1.0)
    stops = np.array([0.0, 0.22, 0.48, 0.74, 0.92, 1.0], dtype=np.float32)
    r_vals = np.array([4, 48, 152, 224, 246, 252], dtype=np.float32)
    g_vals = np.array([4, 10, 28, 108, 206, 246], dtype=np.float32)
    b_vals = np.array([6, 24, 34, 62, 165, 236], dtype=np.float32)
    rgb = np.stack([np.interp(t, stops, r_vals), np.interp(t, stops, g_vals), np.interp(t, stops, b_vals)], axis=-1)
    rgb *= radial_void_mask(rgb.shape[0], inner=0.35, outer=0.96, power=1.9)
    rgb = add_optical_grain(rgb, 4.5)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))


def grade_radiograph_depth(img: Image.Image) -> Image.Image:
    gray_img = ImageOps.autocontrast(img.convert("L"), cutoff=2)
    arr = np.asarray(gray_img, dtype=np.float32) / 255.0
    border = np.concatenate([arr[0, :], arr[-1, :], arr[:, 0], arr[:, -1]])
    if float(np.mean(border)) > 0.55:
        arr = 1.0 - arr
    arr = np.clip((arr ** 1.35) * 1.18, 0.0, 1.0)
    r = np.clip(arr * 242 + (arr * (1.0 - arr)) * 90, 0, 255)
    g = np.clip((arr ** 1.15) * 224, 0, 255)
    b = np.clip((arr ** 1.10) * 226, 0, 255)
    rgb = np.stack([r, g, b], axis=-1)
    rgb *= radial_void_mask(rgb.shape[0], inner=0.45, outer=1.0, power=1.5)
    rgb = add_optical_grain(rgb, 4.0)
    out = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    glow = out.filter(ImageFilter.GaussianBlur(radius=1.8))
    blended = np.clip(np.asarray(out, dtype=np.float32) * 0.86 + np.asarray(glow, dtype=np.float32) * 0.25, 0, 255)
    return Image.fromarray(blended.astype(np.uint8))


def grade_crt_surveillance(img: Image.Image) -> Image.Image:
    enh = ImageEnhance.Contrast(img).enhance(1.35)
    arr = np.asarray(enh, dtype=np.float32) / 255.0
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    desat = lum[..., None] * np.array([1.08, 0.90, 0.88], dtype=np.float32)
    mixed = arr * 0.30 + desat * 0.70
    mixed = np.clip((mixed ** 1.28) * 1.14, 0.0, 1.0) * 255.0
    mixed *= radial_void_mask(mixed.shape[0], inner=0.36, outer=0.95, power=1.8)
    y_idx = np.arange(mixed.shape[0])[:, None, None]
    mixed *= (0.94 + 0.06 * np.sin(y_idx * math.pi / 2.0))
    mixed = add_optical_grain(mixed, 5.0)
    out = Image.fromarray(np.clip(mixed, 0, 255).astype(np.uint8))
    glow = out.filter(ImageFilter.GaussianBlur(radius=2.0))
    res = np.clip(np.asarray(out, dtype=np.float32) * 0.85 + np.asarray(glow, dtype=np.float32) * 0.25, 0, 255)
    return Image.fromarray(res.astype(np.uint8))


def overlay_subtle_reticle(img: Image.Image, seed: int) -> Image.Image:
    r = random.Random(seed)
    w, h = img.size
    layer = Image.new("RGB", (w, h), (0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx = w // 2 + r.randint(-16, 16)
    cy = h // 2 + r.randint(-16, 16)
    col = (195, 38, 38) if r.random() < 0.7 else (210, 205, 196)
    rad = r.randint(48, 92)
    d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), outline=col, width=1)
    if r.random() < 0.55:
        rad2 = int(rad * 0.55)
        d.ellipse((cx - rad2, cy - rad2, cx + rad2, cy + rad2), outline=col, width=1)
    d.line((cx - rad - 18, cy, cx - rad + 10, cy), fill=col, width=1)
    d.line((cx + rad - 10, cy, cx + rad + 18, cy), fill=col, width=1)
    d.line((cx, cy - rad - 18, cx, cy - rad + 10), fill=col, width=1)
    d.line((cx, cy + rad - 10, cx, cy + rad + 18), fill=col, width=1)
    glow = layer.filter(ImageFilter.GaussianBlur(radius=2.0))
    base = np.asarray(img, dtype=np.float32)
    ov = np.asarray(layer, dtype=np.float32) * 0.45 + np.asarray(glow, dtype=np.float32) * 0.55
    return Image.fromarray(np.clip(base + ov, 0, 255).astype(np.uint8))


# ---------------------------------------------------------------------------
# Pillar 4: Canonical Optical CRT Numogram, Radar/Hexagram & Oscilloscopes
# ---------------------------------------------------------------------------

def render_optical_diagram(kind: str, idx: int, size: int = 256) -> Image.Image:
    r = random.Random(9000 + idx)
    S = size * 2
    img = Image.new("RGB", (S, S), (4, 4, 6))
    d = ImageDraw.Draw(img)
    cx, cy = S // 2, S // 2
    crimson = (212, 34, 34)
    bone = (232, 226, 214)
    dim_red = (108, 22, 24)
    dim_bone = (92, 90, 86)

    if kind == "numogram":
        # Map exact canonical geometry.ts coords (x in 0..600, y in 0..1080) cleanly into square S
        angle = r.uniform(-0.22, 0.22)
        scale = r.uniform(0.76, 0.90)
        ca, sa = math.cos(angle), math.sin(angle)
        def map_pt(px, py):
            nx = (px - 300.0) / 520.0
            ny = (py - 540.0) / 520.0
            rx = (nx * ca - ny * sa) * S * 0.46 * scale
            ry = (nx * sa + ny * ca) * S * 0.46 * scale
            return (cx + rx, cy + ry)

        pts = {z: map_pt(*xy) for z, xy in CANON_DIAGRAM.items()}
        for rad in [int(S * 0.20), int(S * 0.34), int(S * 0.44)]:
            d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), outline=(42, 38, 40), width=2)

        for route in CANON_GATE_ROUTES.values():
            d.line([map_pt(*p) for p in route], fill=dim_red, width=2)
        for route in CANON_CURRENT_ROUTES.values():
            d.line([map_pt(*p) for p in route], fill=bone, width=3)
        for a, b in [(9, 0), (8, 1), (7, 2), (6, 3), (5, 4)]:
            d.line((pts[a], pts[b]), fill=crimson, width=5)

        za, zb = r.sample(range(10), 2)
        d.line((pts[za], pts[zb]), fill=(255, 198, 184), width=6)
        for z, (px, py) in pts.items():
            rad = 17 if z in (za, zb) else 11
            fill_c = crimson if z in (za, zb) else (16, 12, 14)
            out_c = bone if z in (za, zb) else crimson
            d.ellipse((px - rad, py - rad, px + rad, py + rad), fill=fill_c, outline=out_c, width=3)

    elif kind == "oscilloscope":
        fx = r.choice([2, 3, 4, 5, 7])
        fy = r.choice([3, 4, 5, 6, 8, 9])
        phase = r.uniform(0, math.pi * 2)
        amp = S * r.uniform(0.30, 0.42)
        for g in range(-3, 4):
            pos = cx + g * (S // 8)
            d.line((pos, 40, pos, S - 40), fill=(30, 24, 26), width=1)
            d.line((40, pos, S - 40, pos), fill=(30, 24, 26), width=1)
        pts = []
        for k in range(600):
            t = (k / 599.0) * math.pi * 2
            x = cx + amp * math.sin(fx * t + phase) * (0.85 + 0.15 * math.cos(t * 3))
            y = cy + amp * math.sin(fy * t)
            pts.append((x, y))
        col = bone if r.random() < 0.55 else crimson
        d.line(pts, fill=col, width=5)
        pts2 = [(cx + (x - cx) * 0.72, cy + (y - cy) * 0.72) for (x, y) in pts]
        d.line(pts2, fill=crimson if col == bone else bone, width=2)

    elif kind == "radar_hexagram":
        for rad in range(44, int(S * 0.44), 38):
            d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), outline=dim_bone, width=2)
        for deg in range(0, 360, 30):
            ang = math.radians(deg)
            d.line((cx, cy, cx + int(S * 0.44 * math.cos(ang)), cy + int(S * 0.44 * math.sin(ang))), fill=(55, 22, 24), width=1)
        ang = math.radians(r.uniform(0, 360))
        d.line((cx, cy, cx + int(S * 0.44 * math.cos(ang)), cy + int(S * 0.44 * math.sin(ang))), fill=crimson, width=5)
        bar_w = int(S * 0.28)
        for row in range(6):
            y = cy - 90 + row * 36
            broken = r.random() < 0.5
            col = bone if row in (0, 3, 5) else crimson
            if broken:
                d.line((cx - bar_w // 2, y, cx - 18, y), fill=col, width=8)
                d.line((cx + 18, y, cx + bar_w // 2, y), fill=col, width=8)
            else:
                d.line((cx - bar_w // 2, y, cx + bar_w // 2, y), fill=col, width=8)

    small = img.resize((size, size), Image.Resampling.LANCZOS)
    b1 = small.filter(ImageFilter.GaussianBlur(radius=2.5))
    b2 = small.filter(ImageFilter.GaussianBlur(radius=7.5))
    arr = (
        np.asarray(small, dtype=np.float32) * 0.85
        + np.asarray(b1, dtype=np.float32) * 0.65
        + np.asarray(b2, dtype=np.float32) * 0.45
    )
    arr *= radial_void_mask(size, inner=0.45, outer=1.02, power=1.5)
    arr = add_optical_grain(arr, 4.5)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


# ---------------------------------------------------------------------------
# Curated Lists
# ---------------------------------------------------------------------------

OPENVERSE_FAUNA = [
    ("lemur", "ring tailed lemur", 16),
    ("aye_aye", "aye-aye lemur", 10),
    ("tarsier", "tarsier nocturnal eyes", 12),
    ("mantis", "praying mantis macro", 18),
    ("moth", "hawkmoth moth dark", 14),
    ("owl", "barn owl eyes night", 16),
    ("bat", "bat face nocturnal", 12),
    ("fox", "red fox night", 14),
    ("wolf", "wolf eyes portrait", 12),
    ("deep_sea", "deep sea jellyfish anglerfish", 16),
    ("beetle", "stag beetle macro", 12),
    ("spider", "jumping spider macro eyes", 14),
    ("raven", "raven crow dark", 10),
]

OPENVERSE_SCANS = [
    ("xray_skull", "skull x-ray radiograph", 18),
    ("xray_animal", "animal skeleton x-ray", 18),
    ("xray_spine", "spine ribcage radiograph x-ray", 16),
    ("sem_insect", "scanning electron microscope insect", 20),
    ("sem_spider", "scanning electron microscope spider beetle", 16),
    ("mri_brain", "brain mri scan", 14),
]

# Wikipedia pages for Sam's explicit list + Atlas thinkers/artists + CCRU circle
WIKIPEDIA_FIGURES = [
    # Sam's explicit named list
    ("gordon_ramsay", "Gordon Ramsay"),
    ("michael_jackson", "Michael Jackson"),
    ("kurt_cobain", "Kurt Cobain"),
    ("tupac_shakur", "Tupac Shakur"),
    ("kim_kardashian", "Kim Kardashian"),
    ("john_cena", "John Cena"),
    ("sasha_grey", "Sasha Grey"),
    ("nick_land", "Nick Land"),
    # Sam's Atlas contemporary & cultural figures
    ("kanye_west", "Kanye West"),
    ("arca", "Arca (musician)"),
    ("rick_owens", "Rick Owens"),
    ("virgil_abloh", "Virgil Abloh"),
    ("yung_lean", "Yung Lean"),
    ("jpegmafia", "JPEGMAFIA"),
    ("tim_hecker", "Tim Hecker"),
    ("walt_disney", "Walt Disney"),
    ("osho", "Rajneesh"),
    ("mark_fisher", "Mark Fisher"),
    ("sadie_plant", "Sadie Plant"),
    ("kode9", "Kode9"),
    ("oneohtrix", "Oneohtrix Point Never"),
    ("benjamin_bratton", "Benjamin H. Bratton"),
    # Historical thinkers, mystics & occultists from Sam's Atlas
    ("nietzsche", "Friedrich Nietzsche"),
    ("bataille", "Georges Bataille"),
    ("deleuze", "Gilles Deleuze"),
    ("guattari", "Félix Guattari"),
    ("foucault", "Michel Foucault"),
    ("derrida", "Jacques Derrida"),
    ("kristeva", "Julia Kristeva"),
    ("lovecraft", "H. P. Lovecraft"),
    ("kant", "Immanuel Kant"),
    ("francis_bacon", "Francis Bacon (artist)"),
    ("artaud", "Antonin Artaud"),
    ("john_dee", "John Dee"),
    ("hildegard", "Hildegard of Bingen"),
    ("teresa_avila", "Teresa of Ávila"),
    ("levinas", "Emmanuel Levinas"),
    ("leguin", "Ursula K. Le Guin"),
    ("marx", "Karl Marx"),
    ("freud", "Sigmund Freud"),
    ("crowley", "Aleister Crowley"),
    ("burroughs", "William S. Burroughs"),
]


def clear_train_dir():
    for f in IMG_DIR.glob("*.png"):
        f.unlink()


def main():
    clear_train_dir()
    manifest = []
    idx = 0
    seen_urls = set()

    # 1. Fauna via Openverse
    print("1/4 Fetching nocturnal & uncanny fauna via Openverse...")
    fauna_count = 0
    for tag, q, lim in OPENVERSE_FAUNA:
        hits = fetch_openverse(q, page_size=lim + 6)
        got = 0
        for h in hits:
            if got >= lim or h["thumb_url"] in seen_urls:
                break
            seen_urls.add(h["thumb_url"])
            img = safe_download(h["thumb_url"], f"fauna_{tag}_{got}", delay=0.15)
            if img is None:
                continue
            sq = center_square_crop(img, 256, bias_top=0.05)
            mode = fauna_count % 3
            out = grade_infrared_trailcam(sq) if mode == 0 else (grade_thermal_clairvoyance(sq) if mode == 1 else grade_radiograph_depth(sq))
            if fauna_count % 4 == 0:
                out = overlay_subtle_reticle(out, idx)
            fname = f"corp_{idx:04d}_fauna_{tag}.png"
            out.save(IMG_DIR / fname)
            manifest.append({"file": fname, "pillar": "fauna", "tag": tag, "title": h["title"], "artist": h["artist"], "license": h["license"], "source_url": h["source_url"]})
            idx += 1
            fauna_count += 1
            got += 1
    print(f"   -> {fauna_count} fauna images curated")

    # 2. Radiographs & SEM via Openverse
    print("2/4 Fetching radiographs & SEM insect scans via Openverse...")
    scan_count = 0
    for tag, q, lim in OPENVERSE_SCANS:
        hits = fetch_openverse(q, page_size=lim + 6)
        got = 0
        for h in hits:
            if got >= lim or h["thumb_url"] in seen_urls:
                break
            seen_urls.add(h["thumb_url"])
            img = safe_download(h["thumb_url"], f"scan_{tag}_{got}", delay=0.15)
            if img is None:
                continue
            sq = center_square_crop(img, 256)
            out = grade_radiograph_depth(sq) if scan_count % 4 != 0 else grade_thermal_clairvoyance(sq)
            if scan_count % 5 == 0:
                out = overlay_subtle_reticle(out, idx)
            fname = f"corp_{idx:04d}_scan_{tag}.png"
            out.save(IMG_DIR / fname)
            manifest.append({"file": fname, "pillar": "radiograph_sem", "tag": tag, "title": h["title"], "artist": h["artist"], "license": h["license"], "source_url": h["source_url"]})
            idx += 1
            scan_count += 1
            got += 1
    print(f"   -> {scan_count} radiograph/SEM images curated")

    # 3. Public Figures via Wikipedia REST Page Summary + Openverse extras (3 optical modalities per verified portrait = rich thermal/IR/CRT representation)
    print("3/4 Fetching historical thinkers & contemporary public figures...")
    fig_count = 0
    found_figures = []
    for tag, page_title in WIKIPEDIA_FIGURES:
        meta = fetch_wikipedia_portrait(page_title)
        img = None
        if meta:
            img = safe_download(meta["thumb_url"], f"wiki_{tag}", delay=0.35)
        if img is None:
            # Fallback to Openverse
            ov = fetch_openverse(f"{page_title} portrait", page_size=4)
            for cand in ov:
                img = safe_download(cand["thumb_url"], f"ov_{tag}", delay=0.2)
                if img is not None:
                    meta = cand
                    break
        if img is None or meta is None:
            print(f"   (skipped {page_title}: no open portrait found)")
            continue
        found_figures.append(page_title)
        # Render 3 distinct optical framing/sensor views (thermal, CRT surveillance, IR trail-cam)
        # so every figure contributes real volumetric diversity without flat duplication
        variants = [
            ("thermal", 0.22, 1.0, grade_thermal_clairvoyance, True),
            ("crt", 0.26, 1.18, grade_crt_surveillance, False),
            ("ir", 0.16, 1.08, grade_infrared_trailcam, (fig_count % 2 == 0)),
        ]
        for vname, bias, zoom, fn, add_ret in variants:
            sq = center_square_crop(img, 256, bias_top=bias, zoom=zoom)
            out = fn(sq)
            if add_ret:
                out = overlay_subtle_reticle(out, idx)
            fname = f"corp_{idx:04d}_fig_{tag}_{vname}.png"
            out.save(IMG_DIR / fname)
            manifest.append({
                "file": fname,
                "pillar": "public_figure",
                "tag": tag,
                "figure_name": page_title,
                "modality": vname,
                "title": meta["title"],
                "artist": meta["artist"],
                "license": meta["license"],
                "source_url": meta["source_url"],
            })
            idx += 1
            fig_count += 1
    print(f"   -> {fig_count} public-figure optical plates from {len(found_figures)} verified figures")
    print(f"   Figures included: {', '.join(found_figures)}")

    # 4. Canonical Optical CRT Diagrams (Numogram, Oscilloscope, Radar/Hexagram)
    print("4/4 Rendering optical CRT Numogram, oscilloscope & radar/hexagram plates...")
    diag_plan = [("numogram", 40), ("oscilloscope", 30), ("radar_hexagram", 30)]
    for kind, count in diag_plan:
        for k in range(count):
            out = render_optical_diagram(kind, idx, 256)
            fname = f"corp_{idx:04d}_opt_{kind}.png"
            out.save(IMG_DIR / fname)
            manifest.append({
                "file": fname,
                "pillar": "optical_diagram",
                "tag": kind,
                "title": f"Canonical CRT optical {kind} #{k:02d}",
                "artist": "Sam Hoyek (procedural Pillow/NumPy render from canonical CCRU geometry)",
                "license": "CC0 / Original",
                "source_url": "local://scripts/build_dataset.py",
            })
            idx += 1

    (OUT_DIR / "dataset_sources.json").write_text(json.dumps(manifest, indent=2))

    # Build 8x6 contact sheet sampled evenly across all 4 pillars
    pillars = ["fauna", "radiograph_sem", "public_figure", "optical_diagram"]
    picked = []
    for p in pillars:
        rows = [m for m in manifest if m["pillar"] == p]
        rng.shuffle(rows)
        picked.extend(rows[:12])
    cols, rows_n, tile = 8, 6, 128
    sheet = Image.new("RGB", (cols * tile, rows_n * tile), (5, 5, 6))
    for k, m in enumerate(picked[: cols * rows_n]):
        im = Image.open(IMG_DIR / m["file"]).resize((tile, tile), Image.Resampling.LANCZOS)
        sheet.paste(im, ((k % cols) * tile, (k // cols) * tile))
    sheet.save(OUT_DIR / "corpus_contact_sheet.jpg", quality=92)

    counts = {p: sum(1 for m in manifest if m["pillar"] == p) for p in pillars}
    print(f"\nDONE! Total curated images: {len(manifest)}")
    print("Breakdown:", counts)
    print(f"Contact sheet: {OUT_DIR / 'corpus_contact_sheet.jpg'}")


if __name__ == "__main__":
    main()

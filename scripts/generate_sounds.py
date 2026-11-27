#!/usr/bin/env python3
"""
Generate 16 distinct, varied-duration audio diffusion clips (2.8s to 11.6s)
into sounds/sound_00.wav .. sounds/sound_15.wav using pre-trained cvssp/audioldm-s-full-v2
(diffusers.AudioLDMPipeline) along Sam's Gradient of Annihilation.
"""

import json
import os
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from diffusers import AudioLDMPipeline

ROOT = Path("/Users/samhoyek/Desktop/studio_local/08.university/postcards-from-my-jungle")
CODEX_PATH = ROOT / "data" / "codex.json"
SOUNDS_DIR = ROOT / "sounds"
SOUNDS_DIR.mkdir(parents=True, exist_ok=True)


def main():
    try:
        os.nice(12)
    except Exception:
        pass

    codex = json.loads(CODEX_PATH.read_text())
    sounds = codex["sounds"]

    device = "mps" if torch.backends.mps.is_available() else ("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Loading cvssp/audioldm-s-full-v2 on device={device}...", flush=True)
    pipe = AudioLDMPipeline.from_pretrained("cvssp/audioldm-s-full-v2", dtype=torch.float32)
    pipe = pipe.to(device)
    sr = 16000

    neg = "Low quality, upbeat pop music, happy guitar, cheerful singing, speech, spoken words."
    t0 = time.time()
    meta = []

    for item in sounds:
        idx = item["id"]
        dur = float(item["duration_s"])
        out_path = ROOT / item["file"]
        print(f"[{idx+1:02d}/16] {item['label']} ({dur:.1f}s) -> {item['file']}", flush=True)
        gen = torch.Generator(device="cpu").manual_seed(4980 + idx)
        try:
            audio = pipe(
                item["prompt"],
                negative_prompt=neg,
                num_inference_steps=60,
                audio_length_in_s=dur,
                generator=gen,
            ).audios[0]
        except Exception as e:
            print(f"  MPS fallback to CPU for clip {idx}: {e}", flush=True)
            pipe = pipe.to("cpu")
            device = "cpu"
            audio = pipe(
                item["prompt"],
                negative_prompt=neg,
                num_inference_steps=50,
                audio_length_in_s=dur,
                generator=gen,
            ).audios[0]

        arr = np.asarray(audio, dtype=np.float32)
        peak = float(np.max(np.abs(arr)))
        if peak > 1e-6:
            arr = arr * (0.84 / peak)
        fade = min(int(sr * 0.025), len(arr) // 10)
        if fade > 0:
            arr[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
            arr[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)

        sf.write(out_path, arr, sr)
        actual_dur = round(len(arr) / sr, 2)
        meta.append({
            "id": idx,
            "file": item["file"],
            "requested_s": dur,
            "actual_s": actual_dur,
            "sample_rate": sr,
            "size_kb": round(out_path.stat().st_size / 1024, 1),
        })
        print(f"   saved ({actual_dur}s, {meta[-1]['size_kb']} KB)", flush=True)

    (ROOT / "process").mkdir(exist_ok=True)
    (ROOT / "process" / "audio_stats.json").write_text(
        json.dumps({"model": "cvssp/audioldm-s-full-v2", "device": device, "elapsed_s": round(time.time() - t0, 1), "clips": meta}, indent=2)
    )
    print(f"All 16 varied-duration sounds generated in {time.time()-t0:.1f}s!")


if __name__ == "__main__":
    main()

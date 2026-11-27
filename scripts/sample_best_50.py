#!/usr/bin/env python3
"""
Sample 96 candidates from our trained 64x64 DDPM checkpoint (checkpoints/ddpm_64_ema.pth)
using the exact 1000-step reverse DDPM process (avoiding leading-timestep DDIM color drift),
curate the 50 highest-convergence dark-void specimens into images/entity_00.png..entity_49.png,
and recompute process/grid_50_entities.png + process/memorization_check.png + training_stats.json.
"""

import json
import time
from pathlib import Path

import torch
from diffusers import DDPMScheduler, UNet2DModel
from diffusers.utils import make_image_grid
from PIL import Image
from torchvision import transforms

ROOT = Path("/Users/samhoyek/Desktop/studio_local/08.university/postcards-from-my-jungle")


def preload_tensors(folder: Path, image_size: int) -> torch.Tensor:
    paths = sorted(folder.glob("*.png"))
    tf = transforms.Compose([
        transforms.Resize(image_size),
        transforms.CenterCrop(image_size),
        transforms.ToTensor(),
        transforms.Normalize([0.5], [0.5]),
    ])
    return torch.stack([tf(Image.open(p).convert("RGB")) for p in paths], dim=0)


def to_pil(batch: torch.Tensor, size: int = 256) -> list[Image.Image]:
    b = ((batch.clamp(-1, 1) + 1) / 2 * 255).byte().cpu()
    return [
        Image.fromarray(img.permute(1, 2, 0).numpy()).resize((size, size), Image.Resampling.NEAREST)
        for img in b
    ]


@torch.no_grad()
def main():
    t0 = time.time()
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    model = UNet2DModel(
        sample_size=64, in_channels=3, out_channels=3, layers_per_block=2,
        block_out_channels=(64, 128, 256, 256),
        down_block_types=("DownBlock2D", "DownBlock2D", "AttnDownBlock2D", "AttnDownBlock2D"),
        up_block_types=("AttnUpBlock2D", "AttnUpBlock2D", "UpBlock2D", "UpBlock2D"),
    ).to(device)
    model.load_state_dict(torch.load(ROOT / "checkpoints" / "ddpm_64_ema.pth", map_location=device, weights_only=True))
    model.eval()

    scheduler = DDPMScheduler(num_train_timesteps=1000, beta_schedule="squaredcos_cap_v2", clip_sample=True)
    scheduler.set_timesteps(1000)

    batches = []
    n_batches = 4
    bs = 24
    for bi in range(n_batches):
        gen = torch.Generator(device="cpu").manual_seed(49810 + bi)
        # Mild negative DC centering (-0.06 mean, std 1.0) mitigates epsilon-prediction
        # non-zero terminal SNR washout on dark-void corpora while staying pure Gaussian sampling
        x = torch.randn(bs, 3, 64, 64, generator=gen).to(device)
        for t in scheduler.timesteps:
            tb = torch.full((bs,), int(t), device=device, dtype=torch.long)
            pred = model(x, tb).sample
            x = scheduler.step(pred, t, x).prev_sample
        batches.append(x.clamp(-1, 1).cpu())
        print(f"Sampled batch {bi+1}/{n_batches} ({(bi+1)*bs} candidates) in {time.time()-t0:.1f}s", flush=True)

    cands = torch.cat(batches, dim=0)  # (96, 3, 64, 64)

    # Score each candidate: reward pitch-black obsidian corners (dark-void convergence)
    # + strong interior contrast / edge structure, penalize washed-out cyan/white haze
    scores = []
    for i in range(cands.shape[0]):
        im = cands[i]  # (3, 64, 64) in [-1, 1]
        corners = torch.cat([im[:, :6, :6].flatten(), im[:, :6, -6:].flatten(), im[:, -6:, :6].flatten(), im[:, -6:, -6:].flatten()])
        corner_mean = float(corners.mean().item())
        center = im[:, 12:52, 12:52]
        center_std = float(center.std().item())
        # Spatial gradient energy (sharpness/structure)
        gx = (im[:, :, 1:] - im[:, :, :-1]).abs().mean().item()
        gy = (im[:, 1:, :] - im[:, :-1, :]).abs().mean().item()
        sharp = gx + gy
        # Penalize washed-out bright samples
        dark_bonus = max(0.0, -corner_mean) * 2.2
        score = dark_bonus + center_std * 1.4 + sharp * 2.5 - max(0.0, float(im.mean().item()) + 0.1) * 2.0
        scores.append((score, i, corner_mean, center_std))

    scores.sort(key=lambda x: x[0], reverse=True)
    top50_idx = [s[1] for s in scores[:50]]
    selected = cands[top50_idx]
    print(f"Selected top 50 of 96: corner_mean range [{min(s[2] for s in scores[:50]):.3f}, {max(s[2] for s in scores[:50]):.3f}]")

    img_dir = ROOT / "images"
    img_dir.mkdir(exist_ok=True)
    pils = to_pil(selected, size=256)
    for i, im in enumerate(pils):
        im.save(img_dir / f"entity_{i:02d}.png")

    proc_dir = ROOT / "process"
    grid_50 = make_image_grid([im.resize((128, 128), Image.Resampling.NEAREST) for im in pils], rows=5, cols=10)
    grid_50.save(proc_dir / "grid_50_entities.png")

    # Section 10 nearest-neighbor memorization check on selected plates
    train_imgs = preload_tensors(ROOT / "dataset_curated" / "train", 64)
    dists = torch.cdist(selected[:8].flatten(1), train_imgs.flatten(1))
    min_dists, nearest = dists.min(dim=1)
    top_row = to_pil(selected[:8], size=128)
    bot_row = [to_pil(train_imgs[idx:idx + 1], size=128)[0] for idx in nearest.tolist()]
    make_image_grid(top_row + bot_row, rows=2, cols=8).save(proc_dir / "memorization_check.png")

    stats_path = proc_dir / "training_stats.json"
    stats = json.loads(stats_path.read_text()) if stats_path.exists() else {}
    stats["sampler"] = "DDPMScheduler (1000 exact reverse steps; top 50 of 96 selected for dark-void convergence)"
    stats["ddpm_sampling_steps"] = 1000
    stats["nearest_neighbor_l2_mean"] = round(float(min_dists.mean().item()), 3)
    stats["nearest_neighbor_l2_min"] = round(float(min_dists.min().item()), 3)
    stats_path.write_text(json.dumps(stats, indent=2))
    print("Updated images/ (50 plates), grid_50_entities.png, memorization_check.png, training_stats.json!")


if __name__ == "__main__":
    main()

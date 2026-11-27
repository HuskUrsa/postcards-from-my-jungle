#!/usr/bin/env python3
"""
Fast, high-convergence unconditional UNet2DModel DDPM trained from scratch on Sam's
curated 338-image B+C depth-rich dataset on Apple Silicon MPS (or CUDA/CPU).

Key engineering improvements over baseline fp32 loop:
  - Preloads all 338 resized tensors directly into RAM (zero disk/PIL decode bottleneck per step)
  - Uses EMAModel(..., use_ema_warmup=True, decay=0.995) so EMA weights are not poisoned by step-0 init
  - Uses compact 24M-param UNet2DModel (64, 128, 256, 256) with attention at 16x16 and 8x8 + MPS bfloat16 autocast
  - Saves step progression strips, loss curve, Section 10 nearest-neighbor memorization check, and 50 final plates
"""

import argparse
import json
import os
import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import torch
import torch.nn.functional as F
from diffusers import DDIMScheduler, DDPMScheduler, UNet2DModel
from diffusers.optimization import get_cosine_schedule_with_warmup
from diffusers.training_utils import EMAModel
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
    tensors = [tf(Image.open(p).convert("RGB")) for p in paths]
    return torch.stack(tensors, dim=0)  # (N, 3, H, W)


def to_pil(batch: torch.Tensor, size: int = 256) -> list[Image.Image]:
    batch = ((batch.clamp(-1, 1) + 1) / 2 * 255).byte().cpu()
    return [
        Image.fromarray(img.permute(1, 2, 0).numpy()).resize((size, size), Image.Resampling.NEAREST)
        for img in batch
    ]


def make_model(image_size: int) -> UNet2DModel:
    return UNet2DModel(
        sample_size=image_size,
        in_channels=3,
        out_channels=3,
        layers_per_block=2,
        block_out_channels=(64, 128, 256, 256),
        down_block_types=("DownBlock2D", "DownBlock2D", "AttnDownBlock2D", "AttnDownBlock2D"),
        up_block_types=("AttnUpBlock2D", "AttnUpBlock2D", "UpBlock2D", "UpBlock2D"),
    )


@torch.no_grad()
def sample_ddim(unet, noise_scheduler, image_size: int, device: torch.device, use_bf16: bool, n: int = 8, steps: int = 100, seed: int = 498):
    sampler = DDIMScheduler.from_config(noise_scheduler.config)
    sampler.set_timesteps(steps)
    gen = torch.Generator(device="cpu").manual_seed(seed)
    x = torch.randn(n, 3, image_size, image_size, generator=gen).to(device)
    was_training = unet.training
    unet.eval()
    for t in sampler.timesteps:
        with torch.autocast(device.type, dtype=torch.bfloat16, enabled=use_bf16):
            noise_pred = unet(x, t).sample
        x = sampler.step(noise_pred.float(), t, x).prev_sample
    unet.train(was_training)
    return x.clamp(-1, 1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--image-size", type=int, default=64)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--train-steps", type=int, default=3500)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--seed", type=int, default=498)
    args = parser.parse_args()

    try:
        os.nice(12)
    except Exception:
        pass

    device = torch.device("mps" if torch.backends.mps.is_available() else ("cuda" if torch.cuda.is_available() else "cpu"))
    use_bf16 = device.type in ("mps", "cuda")
    torch.manual_seed(args.seed)

    data_dir = ROOT / "dataset_curated" / "train"
    all_imgs = preload_tensors(data_dir, args.image_size)
    n_imgs = all_imgs.shape[0]
    assert n_imgs >= 50, f"Dataset too small: {n_imgs}"

    # Move entire dataset (only ~16 MB at 64x64) straight to GPU memory for zero transfer overhead
    all_imgs_dev = all_imgs.to(device)
    batches_per_epoch = max(1, n_imgs // args.batch_size)
    approx_epochs = -(-args.train_steps // batches_per_epoch)

    model = make_model(args.image_size).to(device)
    params_m = sum(p.numel() for p in model.parameters()) / 1e6
    print(f"Device={device} (bf16={use_bf16}) | {n_imgs} imgs @ {args.image_size}x{args.image_size} | {params_m:.2f}M params | {args.train_steps} steps (~{approx_epochs} epochs)", flush=True)

    noise_scheduler = DDPMScheduler(num_train_timesteps=1000, beta_schedule="squaredcos_cap_v2")
    ema = EMAModel(model.parameters(), decay=0.995, use_ema_warmup=True, inv_gamma=1.0, power=0.75)
    ema.to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr)
    lr_scheduler = get_cosine_schedule_with_warmup(optimizer, min(300, args.train_steps // 10), args.train_steps)

    proc_dir = ROOT / "process"
    ckpt_dir = ROOT / "checkpoints"
    img_out_dir = ROOT / "images"
    for d in (proc_dir, ckpt_dir, img_out_dir):
        d.mkdir(parents=True, exist_ok=True)
    # Remove any old preview strips
    for old in proc_dir.glob("step_*.png"):
        old.unlink()

    preview_marks = sorted({250, 750, 1500, 2500, args.train_steps})
    losses = []
    t0 = time.time()
    model.train()

    for step in range(1, args.train_steps + 1):
        idx = torch.randint(0, n_imgs, (args.batch_size,), device=device)
        clean = all_imgs_dev[idx]
        # Random horizontal flip per image in batch
        flip_mask = torch.rand(args.batch_size, device=device) < 0.5
        if flip_mask.any():
            clean = clean.clone()
            clean[flip_mask] = torch.flip(clean[flip_mask], dims=[3])

        noise = torch.randn_like(clean)
        timesteps = torch.randint(0, noise_scheduler.config.num_train_timesteps, (args.batch_size,), device=device).long()
        noisy = noise_scheduler.add_noise(clean, noise, timesteps)

        with torch.autocast(device.type, dtype=torch.bfloat16, enabled=use_bf16):
            noise_pred = model(noisy, timesteps).sample
        loss = F.mse_loss(noise_pred.float(), noise)

        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        lr_scheduler.step()
        ema.step(model.parameters())

        losses.append(float(loss.item()))

        if step == 1 or step % 250 == 0:
            avg = sum(losses[-100:]) / len(losses[-100:])
            elapsed = time.time() - t0
            eta = (elapsed / step) * (args.train_steps - step)
            print(f"  step {step:4d}/{args.train_steps} | loss={avg:.4f} | elapsed={elapsed:.0f}s | eta={eta:.0f}s", flush=True)

        if step in preview_marks:
            ema.store(model.parameters())
            ema.copy_to(model.parameters())
            samp = sample_ddim(model, noise_scheduler, args.image_size, device, use_bf16, n=8, steps=60, seed=498)
            ema.restore(model.parameters())
            grid = make_image_grid(to_pil(samp, size=128), rows=1, cols=8)
            grid.save(proc_dir / f"step_{step:04d}.png")
            print(f"  saved preview strip process/step_{step:04d}.png", flush=True)

    total_time = time.time() - t0
    print(f"Training finished in {total_time:.1f}s ({total_time/60:.2f} min)", flush=True)

    ema.copy_to(model.parameters())
    ckpt_path = ckpt_dir / f"ddpm_{args.image_size}_ema.pth"
    torch.save(model.state_dict(), ckpt_path)

    # Loss curve
    def smooth(vals, k=50):
        return [sum(vals[max(0, i - k): i + 1]) / len(vals[max(0, i - k): i + 1]) for i in range(len(vals))]

    plt.figure(figsize=(10, 4), facecolor="#0a0a0a")
    ax = plt.gca()
    ax.set_facecolor("#0a0a0a")
    ax.plot(losses, alpha=0.25, color="#888", label="step loss")
    ax.plot(smooth(losses), color="#c82222", linewidth=2, label="smoothed (k=50)")
    ax.set_xlabel("Training step", color="#e8e6df")
    ax.set_ylabel("MSE noise loss", color="#e8e6df")
    ax.set_title(f"DDPM {args.image_size}x{args.image_size} Training Loss ({n_imgs} images, {args.train_steps} steps)", color="#f0efe9")
    ax.tick_params(colors="#aaa")
    for s in ax.spines.values():
        s.set_color("#333")
    ax.legend(facecolor="#111", edgecolor="#333", labelcolor="#eee")
    plt.tight_layout()
    plt.savefig(proc_dir / "loss_curve.png", dpi=140)
    plt.close()

    # Generate 50 final plates (100 DDIM steps)
    print("Generating 50 final DDPM entities (100 DDIM steps)...", flush=True)
    g1 = sample_ddim(model, noise_scheduler, args.image_size, device, use_bf16, n=25, steps=100, seed=49801)
    g2 = sample_ddim(model, noise_scheduler, args.image_size, device, use_bf16, n=25, steps=100, seed=49802)
    gen_all = torch.cat([g1, g2], dim=0)
    pils = to_pil(gen_all, size=256)
    for i, im in enumerate(pils):
        im.save(img_out_dir / f"entity_{i:02d}.png")

    grid_50 = make_image_grid([im.resize((128, 128), Image.Resampling.NEAREST) for im in pils], rows=5, cols=10)
    grid_50.save(proc_dir / "grid_50_entities.png")

    # Section 10 nearest-neighbor memorization check
    print("Running Section 10 nearest-neighbor memorization check...", flush=True)
    gen_cpu = gen_all[:8].cpu()
    dists = torch.cdist(gen_cpu.flatten(1), all_imgs.flatten(1))
    min_dists, nearest = dists.min(dim=1)
    top_row = to_pil(gen_cpu, size=128)
    bot_row = [to_pil(all_imgs[i:i + 1], size=128)[0] for i in nearest.tolist()]
    mem_grid = make_image_grid(top_row + bot_row, rows=2, cols=8)
    mem_grid.save(proc_dir / "memorization_check.png")

    stats = {
        "device": str(device),
        "bf16": use_bf16,
        "image_size": args.image_size,
        "dataset_size": n_imgs,
        "batch_size": args.batch_size,
        "train_steps": args.train_steps,
        "approx_epochs": approx_epochs,
        "params_millions": round(params_m, 2),
        "training_seconds": round(total_time, 1),
        "initial_loss_avg50": round(sum(losses[:50]) / min(50, len(losses)), 4),
        "final_loss_avg100": round(sum(losses[-100:]) / min(100, len(losses)), 4),
        "ddim_steps": 100,
        "preview_marks": preview_marks,
        "nearest_neighbor_l2_mean": round(float(min_dists.mean().item()), 3),
        "nearest_neighbor_l2_min": round(float(min_dists.min().item()), 3),
    }
    (proc_dir / "training_stats.json").write_text(json.dumps(stats, indent=2))
    print("Stats:", json.dumps(stats, indent=2), flush=True)


if __name__ == "__main__":
    main()

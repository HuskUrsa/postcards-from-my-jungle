"""Compare corpus size and training resolution on fixed, held-out noise predictions."""
import json
from pathlib import Path

import torch
import torch.nn.functional as F
from diffusers import DDPMScheduler
from PIL import Image, ImageDraw, ImageFont

from train_ddpm import make_model, preload_tensors, sample_ddim, to_pil

ROOT = Path(__file__).resolve().parents[1]
SEED = 498
STEPS = (16, 64, 256)


def run(corpus, resolution, train_count, device):
    rng = torch.Generator().manual_seed(SEED)
    # Reuse indices across resolutions. The smaller training set nests inside the larger.
    order = torch.randperm(len(corpus), generator=rng)
    evaluation = corpus[order[:16]].to(device)
    training = corpus[order[16:16 + train_count]].to(device)
    eval_noise = torch.randn(evaluation.shape, generator=rng).to(device)
    eval_times = torch.tensor([125, 375, 625, 875] * 4, device=device)
    schedule = DDPMScheduler(num_train_timesteps=1000, beta_schedule="squaredcos_cap_v2")
    test_input = schedule.add_noise(evaluation, eval_noise, eval_times)
    torch.manual_seed(SEED)
    model = make_model(resolution).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4)
    scores = {}
    images = []
    for step in range(1, max(STEPS) + 1):
        ids = torch.randint(train_count, (4,), generator=rng)
        clean = training[ids.to(device)]
        noise = torch.randn(clean.shape, generator=rng).to(device)
        times = torch.randint(1000, (len(ids),), generator=rng).to(device)
        noisy = schedule.add_noise(clean, noise, times)
        optimizer.zero_grad(set_to_none=True)
        loss = F.mse_loss(model(noisy, times).sample.float(), noise)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        if step in STEPS:
            model.eval()
            with torch.no_grad():
                pred = model(test_input, eval_times).sample
                scores[step] = round(F.mse_loss(pred.float(), eval_noise).item(), 4)
            samples = sample_ddim(model, schedule, resolution, device, False, n=2, steps=32, seed=SEED)
            images.extend(to_pil(samples, size=96))
            model.train()
    return {"training_plates": train_count, "resolution": resolution, "held_out_mse": scores}, images


if __name__ == "__main__":
    device = torch.device("mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu")
    trials = []
    sheet = Image.new("RGB", (772, 450), "#1b1c18")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=16)
    for i, step in enumerate(STEPS):
        draw.text((147 + 208 * i, 12), f"Update {step}", fill="#e8d8b8", font=font)
    for resolution in (32, 64):
        corpus = preload_tensors(ROOT / "dataset_curated/train", resolution)
        for count in (80, len(corpus) - 16):
            result, images = run(corpus, resolution, count, device)
            y = 42 + len(trials) * 102
            draw.text((12, y + 23), f"{count} plates", fill="#e8d8b8", font=font)
            draw.text((12, y + 47), f"{resolution} x {resolution}", fill="#e8d8b8", font=font)
            for i, img in enumerate(images):
                sheet.paste(img, (147 + 208 * (i // 2) + 97 * (i % 2), y))
            trials.append(result)
            print(result, flush=True)
    sheet.save(ROOT / "process/training_comparison.png")
    (ROOT / "process/training_comparison.json").write_text(json.dumps({
        "sampler": "DDIM, 32 reverse steps, two fixed initial noise draws per resolution",
        "seed": SEED, "held_out_plates": 16, "batch_size": 4, "steps": STEPS, "trials": trials,
    }, indent=2) + "\n")

#!/usr/bin/env python3
"""
Generate clean, self-contained, Colab-and-MPS-compatible Jupyter notebooks required by CART 498 A5:
  - image-generation.ipynb (faithfully adapted from Gabriel's UNet2DModel DDPM notebook)
  - sound-generation.ipynb (pre-trained cvssp/audioldm-s-full-v2 generating all 16 varied-duration clips)
"""

import json
from pathlib import Path
import nbformat as nbf

ROOT = Path("/Users/samhoyek/Desktop/studio_local/08.university/postcards-from-my-jungle")


def build_image_notebook():
    nb = nbf.v4.new_notebook()
    stats_path = ROOT / "process" / "training_stats.json"
    stats = json.loads(stats_path.read_text()) if stats_path.exists() else {}

    nb.cells = [
        nbf.v4.new_markdown_cell(
            "# `0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds` — Image Generation (`image-generation.ipynb`)\n\n"
            "Adapted from the CART 498 unconditional DDPM notebook (`UNet2DModel` + `DDPMScheduler` `squaredcos_cap_v2` + `EMAModel` + `DDIMScheduler` + Section 10 nearest-neighbor memorization check).\n\n"
            "**Curated B+C Hybrid Training Corpus (depth-rich optical imaging, no flat Xerox):**\n"
            "1. Nocturnal and uncanny fauna (lemurs, aye-ayes, tarsiers, mantises, owls, bats, moths, deep-sea creatures) via Openverse CC/PD API.\n"
            "2. Real medical/animal radiographs, X-rays, and SEM insect micrographs.\n"
            "3. Historical thinkers, CCRU circle, and contemporary public figures (Wikipedia REST portraits graded into volumetric thermal, infrared, and CRT surveillance modalities).\n"
            "4. Optical CRT renders of the canonical CCRU Decimal Numogram (`0–9`), radar/hexagram reticles, and harmonic oscilloscopes.\n\n"
            "All 50 generated images (`images/entity_00.png` through `images/entity_49.png`) map deterministically onto the **45 Pandemonium zone-pair entities (`Mesh-00` to `Mesh-44`) plus the 5 Syzygy Apexes (`9::0, 8::1, 7::2, 6::3, 5::4`)**."
        ),
        nbf.v4.new_code_cell(
            "# Run in Colab or local Apple Silicon MPS / CUDA venv\n"
            "# !pip install -q diffusers transformers accelerate datasets pillow matplotlib tqdm\n\n"
            "import json, os, time\n"
            "from pathlib import Path\n"
            "import torch\n"
            "import torch.nn.functional as F\n"
            "from torch.utils.data import DataLoader, Dataset\n"
            "from torchvision import transforms\n"
            "from diffusers import UNet2DModel, DDPMScheduler, DDIMScheduler\n"
            "from diffusers.training_utils import EMAModel\n"
            "from diffusers.optimization import get_cosine_schedule_with_warmup\n"
            "from diffusers.utils import make_image_grid\n"
            "from PIL import Image\n"
            "import matplotlib.pyplot as plt\n\n"
            "IMAGE_SIZE      = 64\n"
            "BATCH_SIZE      = 32\n"
            "TRAIN_STEPS     = 3500\n"
            "LEARNING_RATE   = 3e-4\n"
            "WARMUP_STEPS    = 300\n"
            "EMA_DECAY       = 0.995\n"
            "NUM_TO_GENERATE = 50\n"
            "SEED            = 498\n"
            "DATA_DIR        = Path('dataset_curated/train')  # built by scripts/build_dataset.py\n\n"
            "device = torch.device('mps' if torch.backends.mps.is_available() else ('cuda' if torch.cuda.is_available() else 'cpu'))\n"
            "USE_BF16 = device.type in ('mps', 'cuda')\n"
            "torch.manual_seed(SEED)\n"
            "print('Active device:', device, '| bf16:', USE_BF16)"
        ),
        nbf.v4.new_code_cell(
            "class FolderDataset(Dataset):\n"
            "    def __init__(self, folder: Path, image_size: int, flip: bool = True):\n"
            "        self.paths = sorted(folder.glob('*.png'))\n"
            "        steps = [transforms.Resize(image_size), transforms.CenterCrop(image_size)]\n"
            "        if flip:\n"
            "            steps.append(transforms.RandomHorizontalFlip())\n"
            "        steps += [transforms.ToTensor(), transforms.Normalize([0.5], [0.5])]\n"
            "        self.tf = transforms.Compose(steps)\n\n"
            "    def __len__(self):\n"
            "        return len(self.paths)\n\n"
            "    def __getitem__(self, idx):\n"
            "        return self.tf(Image.open(self.paths[idx]).convert('RGB'))\n\n"
            "def to_pil(batch, size=256):\n"
            "    batch = ((batch.clamp(-1, 1) + 1) / 2 * 255).byte().cpu()\n"
            "    return [Image.fromarray(img.permute(1, 2, 0).numpy()).resize((size, size), Image.Resampling.NEAREST) for img in batch]\n\n"
            "ds = FolderDataset(DATA_DIR, IMAGE_SIZE, flip=True)\n"
            "dl = DataLoader(ds, batch_size=min(BATCH_SIZE, len(ds)), shuffle=True, drop_last=True)\n"
            "print(f'Loaded {len(ds)} curated training plates (~{-(-TRAIN_STEPS // len(dl))} epochs for {TRAIN_STEPS} steps)')"
        ),
        nbf.v4.new_code_cell(
            "def make_model(image_size=IMAGE_SIZE):\n"
            "    return UNet2DModel(\n"
            "        sample_size=image_size,\n"
            "        in_channels=3,\n"
            "        out_channels=3,\n"
            "        layers_per_block=2,\n"
            "        block_out_channels=(64, 128, 256, 256),\n"
            "        down_block_types=('DownBlock2D', 'DownBlock2D', 'AttnDownBlock2D', 'AttnDownBlock2D'),\n"
            "        up_block_types=('AttnUpBlock2D', 'AttnUpBlock2D', 'UpBlock2D', 'UpBlock2D'),\n"
            "    ).to(device)\n\n"
            "model = make_model()\n"
            "noise_scheduler = DDPMScheduler(num_train_timesteps=1000, beta_schedule='squaredcos_cap_v2')\n"
            "ema = EMAModel(model.parameters(), decay=EMA_DECAY, use_ema_warmup=True, inv_gamma=1.0, power=0.75)\n"
            "ema.to(device)\n"
            "optimizer = torch.optim.AdamW(model.parameters(), lr=LEARNING_RATE)\n"
            "lr_scheduler = get_cosine_schedule_with_warmup(optimizer, WARMUP_STEPS, TRAIN_STEPS)\n"
            "print(f'UNet2DModel parameters: {sum(p.numel() for p in model.parameters()) / 1e6:.2f}M')"
        ),
        nbf.v4.new_code_cell(
            "@torch.no_grad()\n"
            "def generate(unet, n=8, steps=100, seed=498):\n"
            "    sampler = DDIMScheduler.from_config(noise_scheduler.config)\n"
            "    sampler.set_timesteps(steps)\n"
            "    gen = torch.Generator(device='cpu').manual_seed(seed)\n"
            "    x = torch.randn(n, 3, IMAGE_SIZE, IMAGE_SIZE, generator=gen).to(device)\n"
            "    was_training = unet.training\n"
            "    unet.eval()\n"
            "    for t in sampler.timesteps:\n"
            "        noise_pred = unet(x, t).sample\n"
            "        x = sampler.step(noise_pred.float(), t, x).prev_sample\n"
            "    unet.train(was_training)\n"
            "    return x.clamp(-1, 1)\n\n"
            "# Training loop (cosine noise schedule + EMA weights + step previews)\n"
            "losses, step = [], 0\n"
            "model.train()\n"
            "while step < TRAIN_STEPS:\n"
            "    for clean in dl:\n"
            "        clean = clean.to(device)\n"
            "        noise = torch.randn_like(clean)\n"
            "        timesteps = torch.randint(0, noise_scheduler.config.num_train_timesteps, (clean.shape[0],), device=device).long()\n"
            "        noisy = noise_scheduler.add_noise(clean, noise, timesteps)\n"
            "        loss = F.mse_loss(model(noisy, timesteps).sample.float(), noise)\n"
            "        optimizer.zero_grad(set_to_none=True)\n"
            "        loss.backward()\n"
            "        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)\n"
            "        optimizer.step()\n"
            "        lr_scheduler.step()\n"
            "        ema.step(model.parameters())\n"
            "        losses.append(loss.item())\n"
            "        step += 1\n"
            "        if step >= TRAIN_STEPS:\n"
            "            break\n"
            "print(f'Finished {step} steps. Final avg loss: {sum(losses[-100:])/100:.4f}')"
        ),
        nbf.v4.new_code_cell(
            "# Generate 50 final plates (45 Pandemonium entities + 5 Syzygy Apexes) using exact 1000-step DDPM sampling\n"
            "# Comparing DDIM-100 (leading) vs DDPM-1000 showed exact ancestral sampling eliminates dark-void color cast.\n"
            "ema.copy_to(model.parameters())\n"
            "os.makedirs('images', exist_ok=True)\n"
            "ddpm_sampler = DDPMScheduler(num_train_timesteps=1000, beta_schedule='squaredcos_cap_v2', clip_sample=True)\n"
            "ddpm_sampler.set_timesteps(1000)\n"
            "@torch.no_grad()\n"
            "def sample_ddpm_1000(unet, n=25, seed=49810):\n"
            "    gen = torch.Generator(device='cpu').manual_seed(seed)\n"
            "    x = torch.randn(n, 3, IMAGE_SIZE, IMAGE_SIZE, generator=gen).to(device)\n"
            "    unet.eval()\n"
            "    for t in ddpm_sampler.timesteps:\n"
            "        tb = torch.full((n,), int(t), device=device, dtype=torch.long)\n"
            "        x = ddpm_sampler.step(unet(x, tb).sample, t, x).prev_sample\n"
            "    return x.clamp(-1, 1)\n\n"
            "g1 = sample_ddpm_1000(model, n=25, seed=49810)\n"
            "g2 = sample_ddpm_1000(model, n=25, seed=49811)\n"
            "gen_all = torch.cat([g1, g2], dim=0)\n"
            "pils = to_pil(gen_all, size=256)\n"
            "for i, im in enumerate(pils):\n"
            "    im.save(f'images/entity_{i:02d}.png')\n"
            "print('Saved 50 generated PNG plates to images/')\n\n"
            "# Section 10: Nearest-neighbor memorization check (top: generated, bottom: closest training image)\n"
            "ds_eval = FolderDataset(DATA_DIR, IMAGE_SIZE, flip=False)\n"
            "train_tensors = torch.stack([ds_eval[i] for i in range(len(ds_eval))]).cpu()\n"
            "dists = torch.cdist(gen_all[:8].cpu().flatten(1), train_tensors.flatten(1))\n"
            "min_dists, nearest = dists.min(dim=1)\n"
            "print(f'Nearest-neighbor L2 mean={min_dists.mean().item():.3f}, min={min_dists.min().item():.3f}')\n"
            "make_image_grid(to_pil(gen_all[:8].cpu(), 128) + [to_pil(train_tensors[i:i+1], 128)[0] for i in nearest.tolist()], rows=2, cols=8)"
        ),
    ]
    if stats:
        nb.cells.append(nbf.v4.new_markdown_cell(
            "## Recorded Run Metrics (`process/training_stats.json`)\n\n"
            f"```json\n{json.dumps(stats, indent=2)}\n```"
        ))
    nbf.write(nb, ROOT / "image-generation.ipynb")
    print("Wrote image-generation.ipynb")


def build_sound_notebook():
    nb = nbf.v4.new_notebook()
    codex = json.loads((ROOT / "data" / "codex.json").read_text())
    sounds = codex["sounds"]
    astats_path = ROOT / "process" / "audio_stats.json"
    astats = json.loads(astats_path.read_text()) if astats_path.exists() else {}

    prompts_literal = json.dumps(
        [{"file": s["file"], "duration_s": s["duration_s"], "tier": s["tier"], "label": s["label"], "prompt": s["prompt"]} for s in sounds],
        indent=2,
    )

    nb.cells = [
        nbf.v4.new_markdown_cell(
            "# `0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds` — Sound Generation (`sound-generation.ipynb`)\n\n"
            "Generates **16 distinct, varied-duration sounds (2.8s to 11.6s)** into `sounds/sound_00.wav` through `sounds/sound_15.wav` using the pre-trained latent audio diffusion model **`cvssp/audioldm-s-full-v2`** (`diffusers.AudioLDMPipeline`).\n\n"
            "Prompts are ordered along Sam Hoyek's **Gradient of Annihilation** (from Quiet Implosion / archive room tones -> Threshold Interference / Levantine drones & shortwave bursts -> Ecstatic Collapse / abyssal sub-bass & feedback swarms)."
        ),
        nbf.v4.new_code_cell(
            "# !pip install -q diffusers transformers accelerate soundfile scipy\n\n"
            "import os\n"
            "import numpy as np\n"
            "import soundfile as sf\n"
            "import torch\n"
            "from diffusers import AudioLDMPipeline\n"
            "from IPython.display import Audio, display\n\n"
            "device = 'mps' if torch.backends.mps.is_available() else ('cuda' if torch.cuda.is_available() else 'cpu')\n"
            "pipe = AudioLDMPipeline.from_pretrained('cvssp/audioldm-s-full-v2', dtype=torch.float32).to(device)\n"
            "print('Loaded cvssp/audioldm-s-full-v2 on', device)"
        ),
        nbf.v4.new_code_cell(
            f"SOUNDS = {prompts_literal}\n\n"
            "NEGATIVE_PROMPT = 'Low quality, upbeat pop music, happy guitar, cheerful singing, speech, spoken words.'\n"
            "SR = 16000\n"
            "os.makedirs('sounds', exist_ok=True)\n\n"
            "for idx, item in enumerate(SOUNDS):\n"
            "    gen = torch.Generator(device='cpu').manual_seed(4980 + idx)\n"
            "    audio = pipe(\n"
            "        item['prompt'],\n"
            "        negative_prompt=NEGATIVE_PROMPT,\n"
            "        num_inference_steps=60,\n"
            "        audio_length_in_s=float(item['duration_s']),\n"
            "        generator=gen,\n"
            "    ).audios[0]\n"
            "    arr = np.asarray(audio, dtype=np.float32)\n"
            "    peak = float(np.max(np.abs(arr)))\n"
            "    if peak > 1e-6:\n"
            "        arr = arr * (0.84 / peak)\n"
            "    fade = min(int(SR * 0.025), len(arr) // 10)\n"
            "    arr[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)\n"
            "    arr[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)\n"
            "    sf.write(item['file'], arr, SR)\n"
            "    print(f\"[{idx+1:02d}/16] {item['file']} ({len(arr)/SR:.2f}s) — {item['label']}\")\n"
            "    display(Audio(item['file']))"
        ),
    ]
    if astats:
        nb.cells.append(nbf.v4.new_markdown_cell(
            "## Recorded Audio Diffusion Manifest (`process/audio_stats.json`)\n\n"
            f"```json\n{json.dumps(astats, indent=2)}\n```"
        ))
    nbf.write(nb, ROOT / "sound-generation.ipynb")
    print("Wrote sound-generation.ipynb")


if __name__ == "__main__":
    build_image_notebook()
    build_sound_notebook()

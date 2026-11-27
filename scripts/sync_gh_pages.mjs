import fs from "node:fs";
import path from "node:path";
const root = process.cwd(),
  dist = path.join(root, "dist");
const dirs = ["assets", "fonts", "models", "textures"];
for (const dir of dirs)
  if (!fs.statSync(path.join(dist, dir)).isDirectory())
    throw Error("Missing build directory " + dir);
for (const dir of dirs) {
  const dst = path.join(root, dir);
  fs.rmSync(dst, { recursive: true, force: true });
  fs.cpSync(path.join(dist, dir), dst, { recursive: true });
}
// Both Vite preview and the root static site resolve these original media paths.
for (const source of [
  "images", "sounds", "data", "process", "prompts",
  "image-generation.ipynb", "sound-generation.ipynb", "ATTRIBUTION.md",
  "scripts/build_dataset.py", "scripts/compare_training.py", "scripts/train_ddpm.py",
  "scripts/sample_best_50.py", "scripts/generate_sounds.py",
]) {
  fs.cpSync(path.join(root, source), path.join(dist, source), { recursive: true });
}
for (const name of ["index.html", ".nojekyll"])
  fs.copyFileSync(path.join(dist, name), path.join(root, name));
console.log("Synced root index, assets, fonts, models and textures.");

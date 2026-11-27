import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "dist");

// Copy built index.html -> root index.html
fs.copyFileSync(path.join(dist, "index.html"), path.join(root, "index.html"));

// Replace root assets/ cleanly
const rootAssets = path.join(root, "assets");
fs.rmSync(rootAssets, { recursive: true, force: true });
fs.cpSync(path.join(dist, "assets"), rootAssets, { recursive: true });

// Ensure root fonts/ exists cleanly
const distFonts = path.join(dist, "fonts");
if (fs.existsSync(distFonts)) {
  const rootFonts = path.join(root, "fonts");
  fs.rmSync(rootFonts, { recursive: true, force: true });
  fs.cpSync(distFonts, rootFonts, { recursive: true });
}

console.log("Synced Vite build -> root index.html, assets/, and fonts/ for GitHub Pages.");

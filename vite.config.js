import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const repo = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig({
  plugins: [
    react(),
    {
      name: "assignment-source-media",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (
            /^\/(?:images\/entity_\d\d\.png|sounds\/sound_\d\d\.wav|data\/codex\.json|(?:image|sound)-generation\.ipynb|prompts\/language_prompt\.md|scripts\/(?:build_dataset|compare_training|train_ddpm|sample_best_50|generate_sounds)\.py|ATTRIBUTION\.md|process\/[\w-]+\.(?:json|png|jpg|md))(?:\?|$)/.test(
              req.url,
            )
          ) {
            req.url = "/@fs/" + repo + req.url.slice(1);
          }
          next();
        });
      },
    },
  ],
  base: "./",
  root: "app_src",
  publicDir: "../public",
  build: {
    license: { fileName: "assets/THIRD-PARTY-LICENSES.md" },
    outDir: "../dist",
    emptyOutDir: true,
    sourcemap: false,
  },
  server: { fs: { allow: [repo] } },
});

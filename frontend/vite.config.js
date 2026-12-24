import { gzipSync } from "node:zlib";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  server: {
    proxy: { "/api/media/": "http://localhost:5000" },
    fs: {
      allow: [
        new URL(".", import.meta.url).pathname,
        new URL("../backend/utils/area.mjs", import.meta.url).pathname,
        new URL("../backend/utils/geometry.mjs", import.meta.url).pathname,
        new URL("../backend/utils/design.json", import.meta.url).pathname,
      ],
    },
  },
  plugins: [
    react(),
    {
      name: "precompress-static-assets",
      apply: "build",
      async writeBundle({ dir }, bundle) {
        if (!dir) return;
        await Promise.all(Object.keys(bundle).filter(name => /\.(js|css)$/.test(name)).map(async name => {
          const file = join(dir, name);
          await writeFile(file + ".gz", gzipSync(await readFile(file)));
        }));
      },
    },
  ],
});

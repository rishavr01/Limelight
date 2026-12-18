import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  server: {
    fs: {
      allow: [
        new URL(".", import.meta.url).pathname,
        new URL("../backend/utils/area.mjs", import.meta.url).pathname,
      ],
    },
  },
  plugins: [react()],
});

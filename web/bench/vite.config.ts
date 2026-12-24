import { defineConfig } from "vite";

export default defineConfig({
  root: "bench",
  build: { outDir: "dist", emptyOutDir: true, target: ["chrome123", "firefox128", "safari18"] },
  preview: {
    host: "127.0.0.1",
    port: 8432,
    // Finer clocks for the measurements. The app itself does not need them.
    headers: {
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
    },
  },
});

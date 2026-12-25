import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import { contentParts } from "../content-parts.ts";

export default defineConfig({
  root: "bench",
  plugins: [svelte({ compilerOptions: { runes: true } }), contentParts()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: ["chrome123", "firefox128", "safari18"],
    rolldownOptions: {
      input: [`${import.meta.dirname}/index.html`, `${import.meta.dirname}/lesson.html`],
    },
  },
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

import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

/** The look of the app, to try and to judge. Nothing here ends up in the app. */
export default defineConfig({
  root: "prototypes",
  // Relative addresses: the built page also works from a folder.
  base: "./",
  plugins: [svelte({ compilerOptions: { runes: true } })],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: ["chrome123", "firefox128", "safari18"],
    reportCompressedSize: false,
  },
  server: { host: "127.0.0.1", port: 8433, strictPort: true },
});

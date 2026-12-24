import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

// `cargo run` listens here; `pnpm dev` sets it for both.
const api = process.env["BATTUTA_API"] ?? "http://127.0.0.1:8421";

export default defineConfig({
  plugins: [
    svelte({ compilerOptions: { runes: true } }),
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      emitTsDeclarations: true,
      strategy: ["localStorage", "preferredLanguage", "baseLocale"],
    }),
  ],
  build: {
    // The oldest browsers we support, all from 2024.
    target: ["chrome123", "firefox128", "safari18"],
    // Read by tools/budgets.ts.
    manifest: true,
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
  },
  server: {
    host: "127.0.0.1",
    port: 8420,
    strictPort: true,
    proxy: { "/api": api },
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});

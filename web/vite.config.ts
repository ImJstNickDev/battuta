import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";
import { contentParts } from "./content-parts.ts";

// Where `pnpm dev` starts the server. On its own, `cargo run` listens on 8080.
const api = process.env["BATTUTA_API"] ?? "http://127.0.0.1:8421";

export default defineConfig({
  plugins: [
    svelte({ compilerOptions: { runes: true } }),
    paraglideVitePlugin({ project: "./project.inlang" }),
    contentParts(),
    {
      name: "no-indents",
      transformIndexHtml: { order: "post", handler: (page) => page.replaceAll(/\n\s+/gu, "\n") },
    },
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
    proxy: { "/api": { target: api, ws: true } },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // A busy computer is no reason to fail.
    testTimeout: 30_000,
    expect: { poll: { timeout: 10_000 } },
    // For the tests of what remembers: on a server, runes do not.
    alias: { "vitest-environment-client": `${import.meta.dirname}/src/state/client.ts` },
  },
});

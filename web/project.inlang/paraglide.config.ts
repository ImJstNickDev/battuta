import { defineConfig } from "@inlang/paraglide-js";

/** Read by the Vite plugin and by the command line, which must write the same files. */
export default defineConfig({
  outdir: "./src/paraglide",
  strategy: ["localStorage", "preferredLanguage", "baseLocale"],
  outputStructure: "message-modules",
  emitTsDeclarations: true,
  // Left out, each tool fills these in its own way. The checks run side by side:
  // one would rewrite the files while another reads them.
  isServer: "import.meta.env.SSR",
  isDevelopment: "import.meta.env.DEV",
});

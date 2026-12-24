import { defineConfig } from "@inlang/paraglide-js";

/** Read by the Vite plugin and by the command line, which must write the same files. */
export default defineConfig({
  outdir: "./src/paraglide",
  strategy: ["localStorage", "preferredLanguage", "baseLocale"],
  outputStructure: "message-modules",
  emitTsDeclarations: true,
});

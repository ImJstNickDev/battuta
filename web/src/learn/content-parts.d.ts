/** Written by `web/content-parts.ts` from the files of `content/`. */
declare module "virtual:content" {
  import type { LayoutInfo } from "./content";

  export const languages: readonly { readonly code: string; readonly name: string }[];
  export const layouts: readonly LayoutInfo[];
  /** By the path of the file without its ending: `languages/it/early`. What a part holds, its name says. */
  export const parts: Readonly<Record<string, () => Promise<{ default: any }>>>;
}

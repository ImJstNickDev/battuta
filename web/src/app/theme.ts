import { keep, root } from "../look/colours";
import type { Settings } from "../model";

/**
 * Light or dark, the colours worn, and how much moves, as the person has chosen. The next visit
 * finds them in the storage: `index.html` puts them on before the first picture. The colours that
 * somebody only tries on are not there.
 */
export function paint(
  { theme, motion, colours }: Pick<Settings, "theme" | "motion" | "colours">,
  tried?: string,
): void {
  root.style.colorScheme = theme === "auto" ? "" : theme;
  root.dataset["motion"] = motion;
  keep("theme", root.style.colorScheme);
  // Most people wear nothing: they do not need the part that knows how. If it cannot come, the
  // colours stay as they are.
  if ((tried ?? colours) !== "plain" || document.adoptedStyleSheets[0])
    import("../look/colours/wear")
      .then((part) => (tried === undefined ? part.default(colours) : part.default(tried, false)))
      .catch(() => {});
}

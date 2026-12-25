import { keep, root } from "../look/colours";
import type { Settings } from "../model";

/**
 * Light or dark, the colours worn, and how much moves, as the person has chosen. The next visit
 * finds them in the storage: `index.html` puts them on before the first picture.
 */
export function paint({
  theme,
  motion,
  colours,
}: Pick<Settings, "theme" | "motion" | "colours">): void {
  root.style.colorScheme = theme === "auto" ? "" : theme;
  root.dataset["motion"] = motion;
  keep("theme", root.style.colorScheme);
  // Most people wear nothing: they do not need the part that knows how.
  if (colours !== "plain" || document.adoptedStyleSheets[0])
    void import("../look/colours/wear").then((part) => part.default(colours));
}

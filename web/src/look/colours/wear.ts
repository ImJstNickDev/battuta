import { keep } from "../colours";
import { rulesOf, sheetOf } from "./sets";

let wanted = "";

/** Puts on a set, and keeps it for the first picture of the next visit, unless it is only tried. */
export default async function wear(id: string, kept = true): Promise<void> {
  const asked = `${id} ${kept}`;
  if (wanted === asked) return;
  wanted = asked;
  const rules = id === "plain" ? "" : await rulesOf(id).then(sheetOf, () => undefined);
  if (wanted !== asked) return;
  if (rules === undefined) {
    // Without the network, what is there stays until somebody asks again.
    wanted = "";
    return;
  }
  // They win over those of `theme.css`: they come later, and have the same weight.
  document.adoptedStyleSheets[0]?.replaceSync(rules);
  if (kept) keep("colours", rules);
}

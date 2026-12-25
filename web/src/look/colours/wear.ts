import { keep } from "../colours";
import { rulesOf, sheetOf } from "./sets";

let wanted = "";

/** Puts on a set, and keeps it for the first picture of the next visit. */
export default async function wear(id: string): Promise<void> {
  if (wanted === id) return;
  wanted = id;
  const rules = id === "plain" ? "" : await rulesOf(id).then(sheetOf, () => undefined);
  if (wanted !== id) return;
  if (rules === undefined) {
    // Without the network, what is there stays until somebody asks again.
    wanted = "";
    return;
  }
  // They win over those of `theme.css`: they come later, and have the same weight.
  document.adoptedStyleSheets[0]?.replaceSync(rules);
  keep("colours", rules);
}

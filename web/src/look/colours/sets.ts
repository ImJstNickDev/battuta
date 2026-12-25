/** Every set of colours. The rules of each are a file of their own, sent when somebody needs them. */
const FILES = import.meta.glob<string>("./*.css", { query: "?inline", import: "default" });

/** `id` is the one of the shop, or `plain`. */
export async function rulesOf(id: string): Promise<string> {
  const load = FILES[`./${id.replace("colours.", "")}.css`];
  if (!load) throw new Error(`no such colours: ${id}`);
  return load();
}

/** Where the system chooses the colours, a set has nothing to say. */
export const sheetOf = (rules: string) => `@media (forced-colors: none) { ${rules} }`;

// The first sheet is for what is worn, also when the shop has something to show before.
document.adoptedStyleSheets[0] ??= new CSSStyleSheet();

const shown = new Set<string>();

/**
 * For the shop, `<div {@attach inColours("colours.frost")}>`: every `.battuta` inside it, with a
 * ground as on any page, shows that set, whatever the person wears.
 */
export const inColours = (id: string) => (element: HTMLElement) => {
  element.dataset["colours"] = id;
  if (!shown.has(id)) void show(id);
};

async function show(id: string): Promise<void> {
  shown.add(id);
  try {
    // The common ones too, or what a set leaves out would be that of the set worn.
    const rules = await Promise.all([rulesOf("plain"), rulesOf(id)]);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(sheetOf(`[data-colours="${id}"] { ${rules.join("")} }`));
    document.adoptedStyleSheets.push(sheet);
  } catch {
    // Offline: until the next try it has the colours of the page.
    shown.delete(id);
  }
}

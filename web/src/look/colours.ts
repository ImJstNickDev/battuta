/**
 * The ground of the page, taken to the rest of the window: around the page, in the bar of the
 * browser, and to the next visit. `index.html` puts it on, with what was worn, before the first
 * picture.
 */
export const root = document.documentElement;

/** For the next visit. Without storage it begins with what everybody has. */
export function keep(name: string, value: string): void {
  try {
    localStorage[name] = value;
  } catch {}
}

export function followGround(app: Element): void {
  const bar = document.querySelector("[name=theme-color]");
  const tint = () => bar?.setAttribute("content", getComputedStyle(root).backgroundColor);
  tint();
  // Another page, another set, light or dark: base.css makes a very short transition of all.
  root.addEventListener("transitionend", ({ target }) => target === root && tint());

  const seen = new MutationObserver(() => {
    const page = app.querySelector(".battuta");
    const ground = page && /\b(sky|pink|mint|lilac|lime|sun)\b/u.exec(page.className)?.[0];
    if (!ground) return;
    seen.observe(page, { attributeFilter: ["class"] });
    root.className = ground;
    // A visit never begins at the end of a stop.
    if (ground !== "sun") keep("ground", ground);
  });
  seen.observe(app, { childList: true });
}

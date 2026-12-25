/**
 * Some people put more room between the letters of every page, with a style sheet or an extension.
 * Names on a step are as large as their letters allow, so the drawings have to know: one letter
 * that nobody sees grows with the others, whenever that happens.
 */
export function followSpacing(): void {
  const letter = document.createElement("span");
  letter.className = "unseen";
  letter.ariaHidden = "true";
  letter.style.width = "auto";
  letter.textContent = "o";
  document.body.append(letter);
  new ResizeObserver(() => {
    const { letterSpacing, fontSize } = getComputedStyle(letter);
    const spaced = (Number.parseFloat(letterSpacing) || 0) / Number.parseFloat(fontSize);
    document.documentElement.style.setProperty("--spaced", String(Math.min(0.2, spaced)));
    document.documentElement.toggleAttribute("data-spaced", spaced > 0);
    dispatchEvent(new Event("spaced"));
  }).observe(letter);
}

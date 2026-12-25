/** Who listens hears the title of the page, and goes on from there. */
export function toTitle(): void {
  const title = document.querySelector("h1");
  title?.setAttribute("tabindex", "-1");
  title?.focus({ preventScroll: true });
}

/**
 * Whether the keyboard has brought the focus here. Under a finger nothing may move, or the click
 * lands beside it. What is taller than the window shows its top, where its name is.
 */
export function reached(target: EventTarget | null): target is Element {
  if (!(target instanceof Element && target.matches(":focus-visible"))) return false;
  if (target.getBoundingClientRect().height > innerHeight)
    requestAnimationFrame(() => target.scrollIntoView({ block: "start", inline: "nearest" }));
  return true;
}

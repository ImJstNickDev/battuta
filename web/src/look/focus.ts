/** Who listens hears the title of the page, and goes on from there. */
export function toTitle(): void {
  const title = document.querySelector("h1");
  title?.setAttribute("tabindex", "-1");
  title?.focus({ preventScroll: true });
}

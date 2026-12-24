/** How the results are closed, in both directions. */

/** The drawing is still opening up, and one more space may be the habit after the last word. */
const PATIENCE = 1500;

/** Listens for the space bar, from the moment the results are on the page. */
export function closeWithSpace(onclose: () => void): (event: KeyboardEvent) => void {
  const opened = performance.now();
  return (event) => {
    if (event.target instanceof Element && event.target.closest("form, a, button")) return;
    if (event.key !== " " || event.repeat) return;
    event.preventDefault();
    if (event.timeStamp - opened > PATIENCE) onclose();
  };
}

/** After the last key the focus would be lost: whoever listens starts from the title. */
export const focused = (heading: HTMLElement) => heading.focus({ preventScroll: true });

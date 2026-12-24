/**
 * What the keys do on a home page: the space bar starts the page of the day, as long as there
 * is one, a letter shows what is known about it, Esc goes back.
 */
export function homeKeys(ready: () => boolean, onstart: () => void) {
  return (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.key === "Escape") {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      return;
    }
    // There the space bar already presses a button, and a letter picks a choice.
    if (event.target instanceof Element && event.target.closest("form, footer")) return;
    if (event.key === " ") {
      if (!ready()) return;
      event.preventDefault();
      onstart();
    } else if (event.key.length === 1) {
      const name = CSS.escape(event.key.toLowerCase());
      document.querySelector<HTMLElement>(`[data-letter="${name}"]`)?.focus();
    }
  };
}

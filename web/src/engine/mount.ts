import { listen } from "./input";
import type { Surface } from "./surface";
import type { Typing } from "./typing";

/**
 * Connects keyboard, state and screen. Everything between the key press and
 * the changed page happens inside this one call, with no framework in between.
 */
export function mount(
  field: HTMLTextAreaElement,
  typing: Typing,
  surface: Surface,
  finished: () => void,
): () => void {
  const show = (index: number) => {
    if (index < 0) return;
    surface.mark(index, typing.mark(index));
    surface.moveCaret(typing.position);
  };
  const stop = listen(field, {
    type(character) {
      const index = typing.type(character);
      show(index);
      if (index >= 0 && typing.finished) finished();
    },
    erase() {
      show(typing.erase());
    },
    eraseWord() {
      typing.eraseWord().forEach(show);
    },
  });
  surface.moveCaret(typing.position);
  return () => {
    stop();
    surface.destroy();
  };
}

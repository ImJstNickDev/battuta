import type { Mark } from "./typing";

/** Shows a text being typed. Every call must be cheap: it runs on each key press. */
export interface Surface {
  mark(index: number, mark: Mark): void;
  moveCaret(index: number): void;
  destroy(): void;
}

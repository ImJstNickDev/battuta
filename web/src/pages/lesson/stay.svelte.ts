/** Whoever types may leave, or lose the focus: nothing is thrown away without a word. */
import { m } from "../../paraglide/messages";

export class Stay {
  /** Something has been typed, and it would be lost. */
  begun = $state(false);
  /** Somebody asked to leave: what was typed would not count, and it has to be said before. */
  leaving = $state(false);
  /** The keys go somewhere else. */
  lost = $state(false);
  /** Caps Lock is on, a slip away from the A: every letter comes out wrong. */
  caps = $state(false);
  #how: { readonly strict?: boolean; readonly keeps?: boolean } = {};
  /** Time passes only while somebody can type, unless it is the same for everybody. */
  readonly going = $derived(this.begun && (this.#how.strict || (!this.lost && !this.leaving)));
  /** The end has come: there is nothing left to lose. */
  over = false;
  field: HTMLTextAreaElement | undefined;

  readonly #gone: () => void;
  /** `strict`: the time never stands still. `keeps`: what was typed counts, so nobody is asked. */
  constructor(gone: () => void, how: { strict?: boolean; keeps?: boolean } = {}) {
    this.#gone = gone;
    this.#how = how;
  }

  readonly label = $derived(this.leaving ? m.lesson_leave_now() : m.lesson_leave());

  back(): void {
    this.field?.focus({ preventScroll: true });
  }

  /** The second time it leaves, and the first too when there is nothing to lose. */
  leave = (): void => {
    if (this.begun && !this.over && !this.leaving && !this.#how.keeps) {
      this.leaving = true;
      this.back();
      return;
    }
    this.over = true;
    this.#gone();
  };

  onkeydown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === "Escape") this.leave();
    if (event.key !== " " || document.activeElement === this.field) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    // It is not a letter: it only brings somebody back.
    event.preventDefault();
    this.back();
  };

  /** Only when a key is up do all systems tell how Caps Lock is now. */
  onkeyup = (event: KeyboardEvent): void => {
    this.caps = event.getModifierState("CapsLock");
  };

  onbeforeunload = (event: BeforeUnloadEvent): void => {
    if (this.begun && !this.over) event.preventDefault();
  };

  onblur = (): void => {
    this.lost = !this.over;
  };

  onfocus = (): void => {
    this.lost = false;
  };
}

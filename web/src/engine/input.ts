import { characters } from "./typing";

export interface Handlers {
  /**
   * `at` is the browser's own time of the key press, and `press` a number that no other press
   * has: `release` names it again.
   */
  type(character: string, at: number, press: number): void;
  erase(at: number, press: number): void;
  eraseWord(at: number, press: number): void;
  /** The key of a press is up, after `hold` milliseconds. Others may have gone down meanwhile. */
  release?(press: number, hold: number): void;
  /** Whether Tab would indent a line here, and must not take the focus away. */
  indents?(): boolean;
}

/** A key that is down, or that has just been. */
interface Key {
  readonly code: string;
  readonly at: number;
}

/**
 * One character always stays in the field, with the cursor after it. An empty
 * field gives no event for Backspace on some systems.
 */
const REST = " ";

/** They type nothing by themselves, and may go down between a dead key and its letter. */
const MODIFIERS = new Set(["Shift", "AltGraph", "Alt", "Control", "Meta", "CapsLock"]);

/** AltGr looks like Ctrl+Alt on some systems, but it types characters. */
const isShortcut = (event: KeyboardEvent) =>
  (event.ctrlKey || event.altKey) && !event.getModifierState("AltGraph");

/**
 * The keys that are down, wherever the focus is: a key still held when a field
 * receives the focus must not type into it. On some systems `event.repeat` does
 * not tell.
 */
const held = new Set<string>();
// The window hears a key after the field, which can still ask if it was held.
addEventListener("keydown", (event) => {
  // The `keyup` may never come: macOS sends none while Command is down, and a
  // menu opened with Alt keeps it.
  if (event.metaKey) held.clear();
  else if (event.code && !isShortcut(event)) held.add(event.code);
});
addEventListener("keyup", ({ code }) => held.delete(code));
addEventListener("blur", () => held.clear());

/**
 * Turns keyboard events on `field` into characters.
 *
 * `keydown` handles the plain keys: it is the earliest event, and cancelling it
 * means the browser never has to update the field. Everything a single key press
 * cannot tell (dead keys, input methods, touch keyboards, shortcuts that erase a
 * word) goes through the slower text events.
 */
export function listen(field: HTMLTextAreaElement, handlers: Handlers): () => void {
  const listening = new AbortController();
  const options = { signal: listening.signal };
  let afterDeadKey = false;
  let presses = 0;
  /** The keys that are down, with the press that each of them made. */
  const down = new Map<string, { press: number; at: number }>();
  /** The key left to the browser: the text that comes next is its work, and has its time. */
  let left: Key | undefined;
  /** A letter that came before its key. */
  let early: { press: number; character: string } | undefined;

  const struck = (key?: Key) => {
    presses += 1;
    if (key?.code) down.set(key.code, { press: presses, at: key.at });
    return presses;
  };
  /** Text arrives some milliseconds after its key. */
  const written = (event: Event) => {
    const key = left;
    left = undefined;
    return { at: key?.at ?? event.timeStamp, press: () => struck(key) };
  };

  const rest = () => {
    field.value = REST;
    field.setSelectionRange(REST.length, REST.length);
  };
  rest();

  field.addEventListener(
    "keydown",
    (event) => {
      const { code, timeStamp: at } = event;
      const repeated = event.repeat || held.has(code);
      if (!repeated) down.delete(code);
      if (!MODIFIERS.has(event.key)) left = event.key === "Dead" ? undefined : { code, at };
      if (event.key === "Dead") afterDeadKey = true;
      if (early && event.keyCode === 229 && event.key === early.character) {
        down.set(code, { press: early.press, at });
        left = undefined;
      }
      early = undefined;
      // 229 means that an input method took the key. Safari marks only this way
      // the key that ends a composition, and sends it after the result.
      if (event.isComposing || event.keyCode === 229 || event.metaKey) return;
      const shortcut = isShortcut(event);
      if (event.ctrlKey && shortcut) return;

      if (event.key === "Backspace" && !event.altKey && !event.ctrlKey) {
        event.preventDefault();
        left = undefined;
        handlers.erase(at, struck(repeated ? undefined : { code, at }));
        return;
      }
      if (event.key === "Tab" && !event.shiftKey && handlers.indents?.()) event.preventDefault();
      const character = event.key === "Enter" ? "\n" : event.key;
      // Named keys ("Dead", "Shift", "Process") are longer than one character.
      if (character.length !== 1) return;
      if (repeated) {
        event.preventDefault();
        left = undefined;
        return;
      }
      // On a Mac, the characters of Option arrive as text.
      if (shortcut) return;
      // Windows can make two characters here, such as ' and t, and name one.
      if (afterDeadKey) {
        afterDeadKey = false;
        return;
      }
      // With Caps Lock, Chromium on X11 says "è" and then writes "È".
      if (character > "\u007F" && event.getModifierState("CapsLock")) return;
      event.preventDefault();
      left = undefined;
      handlers.type(character, at, struck({ code, at }));
    },
    options,
  );

  field.addEventListener(
    "beforeinput",
    (event) => {
      // A composition cannot be cancelled: its result arrives when it ends.
      if (event.isComposing || event.inputType === "insertFromComposition") return;
      event.preventDefault();
      const { at, press } = written(event);
      switch (event.inputType) {
        case "insertText":
          for (const character of characters(event.data ?? "")) {
            handlers.type(character, at, press());
          }
          break;
        case "insertLineBreak":
        case "insertParagraph":
          handlers.type("\n", at, press());
          break;
        case "deleteContentBackward":
          handlers.erase(at, press());
          break;
        case "deleteWordBackward":
          handlers.eraseWord(at, press());
          break;
      }
    },
    options,
  );

  field.addEventListener(
    "compositionend",
    (event) => {
      afterDeadKey = false;
      const known = left !== undefined;
      const { at, press } = written(event);
      for (const character of characters(event.data)) {
        const number = press();
        handlers.type(character, at, number);
        if (!known) early = { press: number, character };
      }
      rest();
    },
    options,
  );

  // The window: the focus may have moved while the key was down.
  addEventListener(
    "keyup",
    ({ code, timeStamp }) => {
      if (left?.code === code) left = undefined;
      const key = down.get(code);
      if (!key) return;
      down.delete(code);
      handlers.release?.(key.press, Math.max(0, timeStamp - key.at));
    },
    options,
  );
  addEventListener("blur", () => down.clear(), options);

  return () => listening.abort();
}

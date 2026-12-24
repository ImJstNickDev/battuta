import { characters } from "./typing";

export interface Handlers {
  /** `at` is the browser's own time of the event that brought the character. */
  type(character: string, at: number): void;
  erase(at: number): void;
  eraseWord(at: number): void;
}

/**
 * One character always stays in the field, with the cursor after it. An empty
 * field gives no event for Backspace on some systems.
 */
const REST = " ";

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

  const rest = () => {
    field.value = REST;
    field.setSelectionRange(REST.length, REST.length);
  };
  rest();

  field.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Dead") afterDeadKey = true;
      // 229 means that an input method took the key. Safari marks only this way
      // the key that ends a composition, and sends it after the result.
      if (event.isComposing || event.keyCode === 229 || event.metaKey) return;
      const shortcut = isShortcut(event);
      if (event.ctrlKey && shortcut) return;

      if (event.key === "Backspace" && !event.altKey && !event.ctrlKey) {
        event.preventDefault();
        handlers.erase(event.timeStamp);
        return;
      }
      const character = event.key === "Enter" ? "\n" : event.key;
      // Named keys ("Dead", "Shift", "Process") are longer than one character.
      if (character.length !== 1) return;
      if (event.repeat || held.has(event.code)) {
        event.preventDefault();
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
      handlers.type(character, event.timeStamp);
    },
    options,
  );

  field.addEventListener(
    "beforeinput",
    (event) => {
      // A composition cannot be cancelled: its result arrives when it ends.
      if (event.isComposing || event.inputType === "insertFromComposition") return;
      event.preventDefault();
      switch (event.inputType) {
        case "insertText":
          for (const character of characters(event.data ?? "")) {
            handlers.type(character, event.timeStamp);
          }
          break;
        case "insertLineBreak":
        case "insertParagraph":
          handlers.type("\n", event.timeStamp);
          break;
        case "deleteContentBackward":
          handlers.erase(event.timeStamp);
          break;
        case "deleteWordBackward":
          handlers.eraseWord(event.timeStamp);
          break;
      }
    },
    options,
  );

  field.addEventListener(
    "compositionend",
    (event) => {
      afterDeadKey = false;
      for (const character of characters(event.data)) handlers.type(character, event.timeStamp);
      rest();
    },
    options,
  );

  return () => listening.abort();
}

import { characters } from "./typing";

export interface Handlers {
  /** `at` is the browser's own time of the key press, not the time we saw it. */
  type(character: string, at: number): void;
  erase(at: number): void;
}

/**
 * One character always stays in the field, with the cursor after it. An empty
 * field gives no event for Backspace on some systems.
 */
const REST = " ";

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
  // `event.repeat` is not reliable on every system, so we track held keys.
  const held = new Set<string>();

  const rest = () => {
    field.value = REST;
    field.setSelectionRange(REST.length, REST.length);
  };
  rest();

  field.addEventListener(
    "keydown",
    (event) => {
      if (event.metaKey) held.clear(); // macOS sends no `keyup` while Command is down.
      if (event.isComposing || event.metaKey) return;
      // AltGr looks like Ctrl+Alt on some systems, and it types characters.
      if (event.ctrlKey && !event.getModifierState("AltGraph")) return;

      if (event.key === "Backspace" && !event.altKey && !event.ctrlKey) {
        event.preventDefault();
        handlers.erase(event.timeStamp);
        return;
      }
      const character = event.key === "Enter" ? "\n" : event.key;
      // Named keys ("Dead", "Shift", "Process") are longer than one character.
      if (character.length !== 1) return;
      event.preventDefault();
      if (held.has(event.code)) return;
      if (event.code) held.add(event.code);
      handlers.type(character, event.timeStamp);
    },
    options,
  );

  field.addEventListener("keyup", (event) => held.delete(event.code), options);
  field.addEventListener("blur", () => held.clear(), options);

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
      }
    },
    options,
  );

  field.addEventListener(
    "compositionend",
    (event) => {
      for (const character of characters(event.data)) handlers.type(character, event.timeStamp);
      rest();
    },
    options,
  );

  return () => listening.abort();
}

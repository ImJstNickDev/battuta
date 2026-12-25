import type { CDPSession, Page } from "@playwright/test";

interface Key {
  code: string;
  shift?: boolean;
}

/** Physical keys of the Italian Windows layout, by the character they type. */
const KEYS = new Map<string, Key>([
  [" ", { code: "Space" }],
  ["\n", { code: "Enter" }],
]);

const plain = (characters: string, codes: string[], modifiers: Omit<Key, "code"> = {}) => {
  Array.from(characters).forEach((character, index) => {
    const code = codes[index];
    if (!code) throw new Error(`no key for ${character}`);
    KEYS.set(character, { code, ...modifiers });
  });
};

const DIGITS = Array.from("1234567890", (digit) => `Digit${digit}`);
const LETTERS = Array.from("abcdefghijklmnopqrstuvwxyz", (letter) => `Key${letter.toUpperCase()}`);
const PUNCTUATION = [
  ["Backquote", "Minus", "Equal", "BracketLeft", "BracketRight"],
  ["Semicolon", "Quote", "Backslash", "IntlBackslash", "Comma", "Period", "Slash"],
].flat();

plain("abcdefghijklmnopqrstuvwxyz", LETTERS);
plain("ABCDEFGHIJKLMNOPQRSTUVWXYZ", LETTERS, { shift: true });
plain("1234567890", DIGITS);
plain('!"£$%&/()=', DIGITS, { shift: true });
plain("\\'ìè+òàù<,.-", PUNCTUATION);
plain("|?^é*ç°§>;:_", PUNCTUATION, { shift: true });
plain("@#[]€", ["Semicolon", "Quote", "BracketLeft", "BracketRight", "KeyE"]);
plain("{}", ["BracketLeft", "BracketRight"], { shift: true });

/** As in Firefox and Safari, where no page can ask which keyboard there is. */
export const sayNoKeyboard = (page: Page): Promise<unknown> =>
  page.addInitScript(() =>
    Object.defineProperty(navigator, "keyboard", { value: undefined, configurable: true }),
  );

/**
 * Presses keys the way an Italian keyboard would, except that nothing can tell
 * Chromium that AltGr is down.
 *
 * Playwright only knows the US layout: other characters arrive as inserted
 * text, without a key press. Chromium lets us send the real thing.
 */
export class ItalianKeyboard {
  readonly #session: CDPSession;

  private constructor(session: CDPSession) {
    this.#session = session;
  }

  static async connect(page: Page): Promise<ItalianKeyboard> {
    return new ItalianKeyboard(await page.context().newCDPSession(page));
  }

  async press(character: string): Promise<void> {
    const key = KEYS.get(character);
    if (!key) throw new Error(`"${character}" is not on the Italian keyboard`);
    const event = {
      key: character === "\n" ? "Enter" : character,
      code: key.code,
      modifiers: key.shift ? 8 : 0,
    };
    const text = character === "\n" ? "\r" : character;
    await this.#session.send("Input.dispatchKeyEvent", { type: "keyDown", text, ...event });
    await this.#session.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
  }

  async type(text: string): Promise<void> {
    for (const character of text) await this.press(character);
  }
}

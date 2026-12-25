import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Handlers } from "./input";
import type { Session, Slip, Typed } from "./session";

/** Just enough of a browser: a window and a field that hear the same events, in that order. */
const { view } = vi.hoisted(() => {
  const window = new EventTarget();
  globalThis.addEventListener = window.addEventListener.bind(window) as typeof addEventListener;
  return { view: window };
});
const { listen } = await import("./input");
const { begin } = await import("./session");

const newField = () =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a whole one needs a browser
  Object.assign(new EventTarget(), {
    value: "",
    setSelectionRange() {},
  }) as unknown as HTMLTextAreaElement;

interface Details {
  key?: string;
  code?: string;
  at?: number;
  repeat?: boolean;
  keyCode?: number;
  isComposing?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  /** Such as AltGraph or CapsLock. */
  state?: string;
  data?: string;
  inputType?: string;
}

/** Says whether the browser may still do its own work with the event. */
function send(field: EventTarget, type: string, { at = 0, state, ...details }: Details): boolean {
  const event = new Event(type, { cancelable: true });
  const all = { ...details, getModifierState: (name: string) => name === state };
  for (const [name, value] of Object.entries({ timeStamp: at, ...all })) {
    Object.defineProperty(event, name, { value });
  }
  field.dispatchEvent(event);
  view.dispatchEvent(event);
  return !event.defaultPrevented;
}

let field: HTMLTextAreaElement;
const down = (key: string, code: string, at: number, more: Details = {}) =>
  send(field, "keydown", { key, code, at, ...more });
const up = (code: string, at: number) => send(field, "keyup", { code, at });
const text = (data: string, at: number, inputType = "insertText") =>
  send(field, "beforeinput", { data, at, inputType });

beforeEach(() => {
  field = newField();
});
afterEach(() => {
  // No key stays down for the next test.
  view.dispatchEvent(new Event("blur"));
});

describe("listen", () => {
  let heard: (string | number)[][];
  let stop: () => void;

  beforeEach(() => {
    heard = [];
    const handlers: Handlers = {
      type: (character, at, press) => heard.push([character, at, press]),
      erase: (at, press) => heard.push(["erase", at, press]),
      eraseWord: (at, press) => heard.push(["word", at, press]),
      release: (press, hold) => heard.push(["up", press, hold]),
    };
    stop = listen(field, handlers);
  });
  afterEach(() => stop());

  it("gives each release to its own press when keys overlap", () => {
    expect(down("a", "KeyA", 100)).toBe(false);
    down("s", "KeyS", 180);
    up("KeyA", 210);
    down("d", "KeyD", 240);
    up("KeyD", 300);
    up("KeyS", 310);
    expect(heard).toEqual([
      ["a", 100, 1],
      ["s", 180, 2],
      ["up", 1, 110],
      ["d", 240, 3],
      ["up", 3, 60],
      ["up", 2, 130],
    ]);
  });

  it("types a held letter once, and erases again and again", () => {
    down("a", "KeyA", 0);
    // Some systems do not say that it is a repetition.
    expect(down("a", "KeyA", 500)).toBe(false);
    up("KeyA", 600);
    down("Backspace", "Backspace", 700);
    down("Backspace", "Backspace", 1200, { repeat: true });
    up("Backspace", 1250);
    expect(heard).toEqual([
      ["a", 0, 1],
      ["up", 1, 600],
      ["erase", 700, 2],
      ["erase", 1200, 3],
      ["up", 2, 550],
    ]);
  });

  it("does not type with a key that was down before", () => {
    const other = newField();
    send(other, "keydown", { key: " ", code: "Space" });
    down(" ", "Space", 30);
    expect(heard).toEqual([]);
  });

  it("does not know how long a key was down if the window lost the focus", () => {
    down("a", "KeyA", 0);
    view.dispatchEvent(new Event("blur"));
    up("KeyA", 9000);
    expect(heard).toEqual([["a", 0, 1]]);
  });

  it("takes the time of the key, not the one of the text", () => {
    // Caps Lock with an accent: Chromium on X11 says "è" and writes "È".
    expect(down("è", "BracketLeft", 100, { state: "CapsLock" })).toBe(true);
    text("È", 109);
    up("BracketLeft", 190);
    expect(heard).toEqual([
      ["È", 100, 1],
      ["up", 1, 90],
    ]);
  });

  it("types with AltGr, and with Option on a Mac", () => {
    down("@", "Semicolon", 10, { ctrlKey: true, altKey: true, state: "AltGraph" });
    expect(down("@", "Semicolon", 50, { repeat: true })).toBe(false);
    up("Semicolon", 60);
    expect(down("{", "BracketLeft", 100, { altKey: true })).toBe(true);
    text("{", 103);
    up("BracketLeft", 170);
    expect(heard).toEqual([
      ["@", 10, 1],
      ["up", 1, 50],
      ["{", 100, 2],
      ["up", 2, 70],
    ]);
  });

  it("leaves shortcuts to the browser, and erases a word with one", () => {
    expect(down("c", "KeyC", 0, { ctrlKey: true })).toBe(true);
    expect(down("d", "KeyD", 10, { altKey: true })).toBe(true);
    expect(down("Tab", "Tab", 20)).toBe(true);
    expect(down("Backspace", "Backspace", 30, { ctrlKey: true })).toBe(true);
    text("", 34, "deleteWordBackward");
    expect(heard).toEqual([["word", 30, 1]]);
  });

  it("types a letter made with a dead key once, on every system", () => {
    // Windows: a second key with the letter, then the text, which may be two characters.
    down("Dead", "Quote", 0);
    up("Quote", 40);
    expect(down("t", "KeyT", 100)).toBe(true);
    text("'t", 104);
    up("KeyT", 180);
    // Chrome on a Mac: the text comes at the end of a composition.
    down("Dead", "Quote", 200, { keyCode: 229 });
    up("Quote", 240);
    down("é", "KeyE", 300, { keyCode: 229, isComposing: true });
    send(field, "compositionend", { data: "é", at: 306 });
    up("KeyE", 390);
    // Safari: the key comes after the letter that it made.
    down("Dead", "Quote", 400, { keyCode: 229 });
    up("Quote", 440);
    send(field, "compositionend", { data: "è", at: 505 });
    down("è", "KeyE", 500, { keyCode: 229 });
    up("KeyE", 580);
    expect(heard).toEqual([
      ["'", 100, 1],
      ["t", 100, 2],
      ["up", 2, 80],
      ["é", 300, 3],
      ["up", 3, 90],
      ["è", 505, 4],
      ["up", 4, 80],
    ]);
  });

  it("gives a letter made with a dead key and Shift to itself, not to Shift", () => {
    // Safari sends the key after the letter.
    down("Dead", "Backquote", 0, { keyCode: 229 });
    up("Backquote", 40);
    down("Shift", "ShiftLeft", 60);
    send(field, "compositionend", { data: "È", at: 205 });
    down("È", "KeyE", 200, { keyCode: 229 });
    up("ShiftLeft", 220);
    up("KeyE", 290);
    expect(heard).toEqual([
      ["È", 205, 1],
      ["up", 1, 90],
    ]);
  });

  it("types what comes without any key", () => {
    text("sì", 50);
    text("", 60, "insertLineBreak");
    text("", 70, "deleteContentBackward");
    text("incollato", 80, "insertFromPaste");
    expect(heard).toEqual([
      ["s", 50, 1],
      ["ì", 50, 2],
      ["\n", 60, 3],
      ["erase", 70, 4],
    ]);
  });
});

describe("begin", () => {
  let told: string[];
  let slips: Slip[];
  let typed: Typed | undefined;
  let running: ReturnType<typeof begin> | undefined;

  function start(options: Partial<Session>) {
    running?.stop();
    told = [];
    slips = [];
    typed = undefined;
    running = begin(field, {
      lines: ["il gatto", "dorme"],
      page: {
        mark: (cell, mark) => told.push(`${cell}=${mark}`),
        moveCaret: (cell) => told.push(`@${cell}`),
        destroy: () => told.push("destroyed"),
      },
      fresh: new Set("g"),
      patience: 1000,
      onneed: (character) => told.push(`needs ${character ?? "nothing"}`),
      onbegin: () => told.push("begun"),
      onslip: (slip) => slips.push(slip),
      onword: (run, share) => told.push(`${run} words, ${share.toFixed(2)}`),
      onfinish: (result) => (typed = result),
      ...options,
    });
    return running;
  }

  let clock = 1000;
  function press(keys: string): void {
    for (const key of keys) {
      const code = key === "<" ? "Backspace" : `Key${key}`;
      down(key === "<" ? "Backspace" : key === "\n" ? "Enter" : key, code, clock);
      up(code, clock + 80.4);
      clock += 100;
    }
  }

  beforeEach(() => {
    vi.useFakeTimers({ now: 1_800_000_000_000 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("tells the speed as the score counts it, and cuts a long pause", () => {
    const speeds: number[] = [];
    start({ onword: (_run, _share, speed) => speeds.push(Math.round(speed)) });
    // "il " in 200 ms: too short to say, so it counts as one second.
    press("il ");
    clock += 60_000;
    press("gatto");
    // Eight letters. Of the minute away, 5 seconds count.
    press(" ");
    expect(speeds).toEqual([180, 95]);
  });

  it("paints, and tells the way, without the first space", () => {
    const { stop } = start({});
    press(" <i");
    expect(told).toEqual(["@0", "0=1", "@1", "begun"]);
    press("l ");
    // A letter that has just arrived is shown at once.
    expect(told.slice(4)).toEqual(["1=1", "@2", "2=1", "@3", "needs g", "1 words, 0.21"]);
    stop();
    expect(told.at(-1)).toBe("destroyed");
    press("g");
    expect(told.at(-1)).toBe("destroyed");
  });

  it("leaves out one wrong key that was for the text before this one", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(clock);
    start({ late: 2000 });
    press("e");
    expect(told).toEqual(["@0"]);
    clock += 1000;
    press("il gatto dorme");
    // The clock begins with the text.
    expect(typed?.strokes.map(({ key }) => key).join("")).toBe("il gatto dorme");
    expect(typed?.strokes[0]?.at).toBe(0);
    // Whoever begins at once with a small letter instead of a capital one is wrong only there.
    now.mockReturnValue(clock);
    start({ late: 2000 });
    press("ee");
    expect(slips).toHaveLength(1);
    // Later nobody is still in the text before.
    now.mockReturnValue(clock - 2000);
    start({ late: 2000 });
    press("e");
    expect(slips).toHaveLength(1);
    now.mockRestore();
  });

  it("takes the plain letter for one that the keyboard does not have, there and nowhere else", () => {
    start({ lines: ["è e"], instead: new Map([["è", "e"]]) });
    press("e e");
    expect(typed?.strokes.map(({ key }) => key)).toEqual(["è", " ", "e"]);
    expect(slips).toEqual([]);
  });

  it("helps after a hesitation, and goes on helping until the right key", () => {
    start({ fresh: new Set() });
    press("i");
    vi.advanceTimersByTime(999);
    expect(told).not.toContain("needs l");
    vi.advanceTimersByTime(1);
    expect(told.at(-1)).toBe("needs l");
    press("x");
    expect(told).not.toContain("needs nothing");
    press("l");
    expect(told.at(-1)).toBe("needs nothing");
    start({ fresh: new Set(), patience: Number.POSITIVE_INFINITY });
    vi.advanceTimersByTime(100_000);
    expect(told).toEqual(["@0"]);
  });

  it("says what went wrong, and that the ball waits", () => {
    start({});
    press("ik");
    expect(slips).toEqual([{ cell: 1, wanted: "l", typed: "k", next: " ", held: true }]);
    // The hands do not wait for a hesitation.
    expect(told.at(-1)).toBe("needs l");
    start({ manner: "flow" });
    press("ik");
    expect(slips).toEqual([{ cell: 1, wanted: "l", typed: "k", next: " ", held: false }]);
    expect(told).not.toContain("needs l");
    start({ patience: Number.POSITIVE_INFINITY });
    press("ik");
    expect(told).not.toContain("needs l");
  });

  it("tells where the word began again", () => {
    start({ manner: "word" });
    press("il gax");
    expect(slips).toEqual([{ cell: 5, wanted: "t", typed: "x", next: "t", held: false }]);
    expect(told.findLast((line) => line.startsWith("@"))).toBe("@3");
  });

  it("tells how many letters were skipped or added when it puts the text right", () => {
    const moved: number[] = [];
    const onrealign = (letters: number) => moved.push(letters);
    start({ manner: "flow", onrealign });
    press("il gtto dorme");
    expect(moved).toEqual([1]);
    start({ manner: "flow", onrealign });
    press("il gaxtto dorme");
    expect(moved).toEqual([1, -1]);
    start({ onrealign });
    press("il gtatto dorme");
    expect(moved).toEqual([1, -1]);
  });

  it("says every key, and which one ends a line", () => {
    const pressed: string[] = [];
    const onpress: Session["onpress"] = (did, key, ends) =>
      pressed.push(`${did} ${key}${ends ? " ends" : ""}`);
    start({ lines: ["la", "è"], onpress });
    press("lxa è");
    expect(pressed).toEqual(["right l", "held x", "right a ends", "right  ", "right è ends"]);
    pressed.length = 0;
    start({ lines: ["l", "a"], glue: "", onpress });
    press("la");
    expect(pressed).toEqual(["right l", "right a"]);
  });

  it("ends a line when its last letter was skipped, and never one that is empty", () => {
    const ends: string[] = [];
    const onpress: Session["onpress"] = (_did, key, over) => over && ends.push(key);
    start({ lines: ["casa", "è"], manner: "flow", onpress });
    press("cas ");
    expect(ends).toEqual([" "]);
    ends.length = 0;
    start({ lines: ["l", "", "a"], glue: "\n", onpress });
    press("l\n\na");
    expect(ends).toEqual(["l", "a"]);
  });

  it("begins code with Enter when its first line is empty, and jumps over the indentation", () => {
    start({ lines: ["", "  a", "  b"], glue: "\n", fresh: new Set() });
    press(" ");
    expect(told).toEqual(["@0"]);
    press("\nax");
    expect(told).toEqual(["@0", "0=1", "@3", "begun", "3=1", "@4", "4=2", "needs \n"]);
    expect(slips).toEqual([{ cell: 4, wanted: "\n", typed: "x", next: "b", held: true }]);
    press("\nb");
    expect(told.filter((line) => line.includes("words"))).toEqual([
      "0 words, 0.88",
      "1 words, 1.00",
    ]);
    expect(typed?.strokes.map(({ key }) => key).join("")).toBe("\nax\nb");
  });

  it("takes no notice of whoever types the indentation of code", () => {
    start({ lines: ["  a b", "  c"], glue: "\n" });
    press("  a  b\n  c");
    expect(slips.map(({ typed: key }) => key)).toEqual([" "]);
    expect(typed?.strokes.map(({ key }) => key).join("")).toBe("a  b\nc");
  });

  it("leaves Tab to the browser, unless a line is indented there", () => {
    start({ lines: ["a", "  b"], glue: "\n" });
    expect(down("Tab", "Tab", 0)).toBe(true);
    press("a\n");
    expect(down("Tab", "Tab", 0)).toBe(false);
    press("b");
    expect(slips).toEqual([]);
    expect(typed?.strokes.map(({ key }) => key).join("")).toBe("a\nb");
  });

  it("counts the words in a row without a mistake, each of them once", () => {
    start({ manner: "flow" });
    press("il gattx dorme");
    expect(told.filter((line) => line.includes("words"))).toEqual([
      "1 words, 0.21",
      "0 words, 0.57",
      "0 words, 0.64",
      "1 words, 1.00",
    ]);
  });

  it("gives back what was typed, with the time that each key stayed down", () => {
    start({ lines: ["è g"], manner: "flow" });
    press("è\ng");
    expect(typed).toEqual({
      strokes: [
        { key: "è", at: 0, hold: 80 },
        { key: "\n", at: 100, hold: 80 },
        // Nobody waits for the last key to come up.
        { key: "g", at: 200, hold: 0 },
      ],
      at: 1_800_000_000_000,
      grain: 1,
    });
  });

  it("ends before the last letter when it is told to, and only once", () => {
    const finished = vi.fn<Session["onfinish"]>();
    const { finish } = start({ onfinish: finished });
    press("il");
    finish();
    press(" ");
    finish();
    expect(finished).toHaveBeenCalledOnce();
    expect(finished.mock.calls[0]?.[0].strokes).toHaveLength(2);
  });
});

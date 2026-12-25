import { readdirSync, readFileSync } from "node:fs";
import { describe as group, expect, it } from "vitest";
import {
  canType,
  type Chord,
  chordsFor,
  describe,
  fingerOf,
  guessLayout,
  layoutLike,
  infoOf,
  placeOf,
} from "./layouts";
import type { Layout } from "./types";

const FOLDER = new URL("../../../content/layouts/", import.meta.url);
const layouts = readdirSync(FOLDER)
  .filter((name) => !name.includes("licence"))
  .map((name): Layout => JSON.parse(readFileSync(new URL(name, FOLDER), "utf8")));
const layout = (id: string) => {
  const found = layouts.find((one) => one.id === id);
  if (!found) throw new Error(`no keyboard ${id}`);
  return found;
};

/** What a keyboard gives for some presses, read again from its file. */
function typed({ keys, dead }: Layout, chords: readonly Chord[]): string {
  let mark: string | undefined;
  let text = "";
  for (const { code, shift, altGr } of chords) {
    const value = code === "Space" ? " " : keys[code]?.[(altGr ? 2 : 0) + (shift ? 1 : 0)];
    if (value === null || value === undefined) throw new Error(`nothing on ${code}`);
    if (typeof value !== "string") mark = value.dead;
    else text += mark === undefined ? value : (dead[mark]?.[value] ?? `${mark}${value}`);
  }
  return text;
}

/** Presses in a short form: `^` is Shift, `+` is AltGr. */
const ways = (id: string, character: string) =>
  chordsFor(layout(id), character)
    .map(({ code, shift, altGr }) => `${shift ? "^" : ""}${altGr ? "+" : ""}${code}`)
    .join(" ");

group.each(layouts)("$id", (one) => {
  const values = Object.values(one.keys).flat();

  it("has a place and a finger for every key", () => {
    for (const code of Object.keys(one.keys)) expect(placeOf(code, one.shape), code).toBeDefined();
    const places = Object.keys(one.keys).map((code) => JSON.stringify(placeOf(code, one.shape)));
    expect(new Set(places).size).toBe(places.length);
    expect(places).not.toContain(JSON.stringify(placeOf("Enter", one.shape)));
  });

  it("types every character it has, and what it types is that character", () => {
    const marked = values
      .filter((value) => value !== null && typeof value !== "string")
      .flatMap(({ dead }) => Object.values(one.dead[dead] ?? {}));
    const all = new Set([...values.filter((value) => typeof value === "string"), ...marked]);
    for (const character of all) {
      const chords = chordsFor(one, character);
      expect(chords.length, character).toBeGreaterThan(0);
      expect(typed(one, chords)).toBe(character);
    }
  });

  it("says what each of its dead keys gives", () => {
    for (const value of values)
      if (value !== null && typeof value !== "string")
        expect(one.dead).toHaveProperty([value.dead]);
  });
});

group("chordsFor", () => {
  it("knows the Italian keyboard of Windows", () => {
    expect(ways("it-windows", "è")).toBe("BracketLeft");
    expect(ways("it-windows", "é")).toBe("^BracketLeft");
    expect(ways("it-windows", "[")).toBe("+BracketLeft");
    expect(ways("it-windows", "{")).toBe("^+BracketLeft");
    expect(ways("it-windows", "@")).toBe("+Semicolon");
    expect(ways("it-windows", "#")).toBe("+Quote");
    expect(ways("it-windows", "<")).toBe("IntlBackslash");
    expect(canType(layout("it-windows"), "~")).toBe(false);
    expect(canType(layout("it-windows"), "`")).toBe(false);
    expect(canType(layout("it-windows"), "È")).toBe(false);
  });

  it("takes the key with the character printed on it, when two are as short", () => {
    expect(ways("it-linux", "[")).toBe("+BracketLeft");
    expect(ways("it-linux", "@")).toBe("+Semicolon");
    expect(ways("it-linux", "~")).toBe("+Equal");
    expect(ways("it-linux", "`")).toBe("+Minus");
    // Without Shift it is shorter.
    expect(ways("it-linux", "{")).toBe("+Digit7");
    expect(ways("it-linux", "È")).toBe("+Backslash ^KeyE");
  });

  it("knows that Macs are different", () => {
    expect(ways("it-mac", "~")).toBe("+Digit5");
    expect(ways("it-mac", "`")).toBe("+Backquote");
    expect(ways("it-mac", "@")).toBe("+Semicolon");
    expect(ways("it-mac", "€")).toBe("+KeyE");
    expect(ways("uk-mac", "#")).toBe("+Digit3");
    expect(ways("uk-mac", "`")).toBe("IntlBackslash");
    expect(ways("us-mac", "é")).toBe("+KeyE KeyE");
  });

  it("presses the space after a dead key, for the mark alone", () => {
    expect(ways("us-intl-windows", "'")).toBe("Quote Space");
    expect(ways("us-intl-windows", '"')).toBe("^Quote Space");
    expect(ways("us-intl-windows", "à")).toBe("Backquote KeyA");
    // One press is shorter than two.
    expect(ways("us-intl-windows", "é")).toBe("+KeyE");
    expect(ways("us-intl-linux", "'")).toBe("+Quote");
  });

  it("tells the British keyboard from the American one", () => {
    expect(ways("uk-windows", '"')).toBe("^Digit2");
    expect(ways("us", '"')).toBe("^Quote");
    expect(ways("uk-windows", "#")).toBe("Backslash");
    expect(ways("uk-windows", "\\")).toBe("IntlBackslash");
    expect(ways("us", "\\")).toBe("Backslash");
  });
});

const fingers = (codes: string) => codes.split(" ").map(fingerOf).join("");

const at = (code: string) => describe({ code, shift: true, altGr: true }).hold;

const way = (code: string, shape?: Layout["shape"]) => {
  const { across, up, rest } = describe({ code, shift: false, altGr: false }, shape);
  return [across, up, rest];
};

group("fingers", () => {
  it("gives every lane to its finger", () => {
    expect(fingers("Digit1 Digit2 Digit3 Digit4 Digit5")).toBe("01233");
    expect(fingers("Digit6 Digit7 Digit8 Digit9 Digit0")).toBe("66789");
    expect(fingers("KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash")).toBe("0123366789");
    expect(fingers("Backquote IntlBackslash Tab ShiftLeft")).toBe("0000");
    expect(fingers("Minus Equal BracketRight Backslash Enter Backspace ShiftRight")).toBe(
      "9999999",
    );
    expect(fingers("Space AltRight")).toBe("55");
  });

  it("holds Shift with the hand that does not strike, and AltGr with the thumb", () => {
    expect(at("KeyA")).toEqual([
      { key: "shift", finger: 9 },
      { key: "altGr", finger: 5 },
    ]);
    expect(at("KeyP")[0]).toEqual({ key: "shift", finger: 0 });
  });

  it("says how far a key is from where the finger rests", () => {
    expect(way("KeyF")).toEqual([0, 0, "KeyF"]);
    expect(way("KeyY")).toEqual([-1, 1, "KeyJ"]);
    expect(way("KeyB")).toEqual([1, -1, "KeyF"]);
    expect(way("Backslash")).toEqual([2, 0, "Semicolon"]);
    expect(way("Backslash", "ansi")).toEqual([3, 1, "Semicolon"]);
    expect(way("Space")).toEqual([0, 0, "Space"]);
  });
});

const says = (keys: Record<string, string>) => new Map(Object.entries(keys));

const infos = layouts.map(infoOf);
const like = (platform: string, languages: string[], keys?: ReadonlyMap<string, string>) =>
  layoutLike(infos, platform, languages, keys);

group("layoutLike", () => {
  it("believes the browser before the language", () => {
    const italian = says({ Semicolon: "ò", Backslash: "ù", Quote: "à" });
    expect(like("Linux x86_64", ["en-US"], italian)).toBe("it-linux");
    expect(like("MacIntel", ["en-US"], italian)).toBe("it-mac");
    const british = says({ Semicolon: ";", Backslash: "#", Quote: "'" });
    expect(like("Windows", ["it"], british)).toBe("uk-windows");
    const american = says({ Semicolon: ";", Backslash: "\\", Quote: "'" });
    expect(like("Windows", ["it"], american)).toBe("us");
    const international = says({ Semicolon: ";", Backslash: "\\", Quote: "´" });
    expect(like("Windows", ["it"], international)).toBe("us-intl-windows");
  });

  it("knows a keyboard by all of its keys, not by those that many share", () => {
    for (const one of layouts) {
      const keys = Object.entries(one.keys).flatMap(([code, [own]]): [string, string][] =>
        typeof own === "string" ? [[code, own]] : own ? [[code, "´"]] : [],
      );
      const platform = one.system === "any" ? "Linux" : one.system;
      expect(like(platform, ["fr"], new Map(keys)), one.id).toBe(one.id);
    }
    const german = says({ Semicolon: "ö", Quote: "ä", KeyY: "z", KeyZ: "y", KeyQ: "q", KeyA: "a" });
    expect(like("Linux", ["it"], german)).toBe("it-linux");
  });

  it("falls back on the first language it has", () => {
    expect(like("Win32", ["de-DE", "it-IT", "en"])).toBe("it-windows");
    expect(like("MacIntel", ["en-GB"])).toBe("uk-mac");
    expect(like("Linux", ["en-GB"])).toBe("uk-windows");
    expect(like("Linux", ["de"], says({ Semicolon: "ö" }))).toBe("us");
    expect(like("", [])).toBe("us");
  });

  it("only names keyboards that exist", () => {
    const ids = new Set(layouts.map(({ id }) => id));
    for (const platform of ["Win32", "MacIntel", "Linux"])
      for (const language of ["it", "en-GB", "en-US", "fr"])
        for (const Semicolon of ["ò", ";", "ö"])
          for (const Quote of ["'", "´"]) {
            const keys = says({ Semicolon, Quote, Backslash: "\\" });
            expect(ids).toContain(like(platform, [language], keys));
          }
  });

  it("does not fail where the browser says nothing", async () => {
    expect(layouts.map(({ id }) => id)).toContain(await guessLayout(infos));
  });
});

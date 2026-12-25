import { describe, expect, it } from "vitest";
import type { LayoutInfo } from "../../learn/content";
import type { KeyValue, Layout } from "../../learn/types";
import { isAsked, layoutOf, layoutsLike, type Pressed, writtenOn } from "./keyboard";

const layout = (
  id: string,
  shape: Layout["shape"],
  semicolon: KeyValue,
  quote: KeyValue,
  backslash: KeyValue,
): Layout => ({
  id,
  shape,
  name: { en: id },
  system: "any",
  keys: { Semicolon: [semicolon], Quote: [quote], Backslash: [backslash] },
  dead: {},
});

const LAYOUTS = [
  layout("us", "ansi", ";", "'", "\\"),
  layout("it-linux", "iso", "ò", "à", "ù"),
  layout("us-intl-linux", "ansi", ";", { dead: "'" }, "\\"),
  layout("uk-windows", "iso", ";", "'", "#"),
];

const press = (...keys: readonly string[]): Pressed[] =>
  keys.map((key, index) => ({
    key,
    code: key === "Enter" ? key : (["Semicolon", "Quote", "Backslash"][index] ?? ""),
  }));

describe("the three keys after the L", () => {
  it.each([
    ["it-linux", press("ò", "à", "ù")],
    ["it-linux", press("Ò", "À", "Ù")],
    ["us", press(";", "'", "Enter")],
    ["us-intl-linux", press(";", "Dead", "Enter")],
    ["uk-windows", press(";", "'", "#")],
    // An American layout on a keyboard with the tall Enter.
    ["us", press(";", "'", "\\")],
    ["us-intl-linux", press(";", "Dead", "\\")],
  ])("say that it is %s", (id, pressed) => {
    expect(layoutOf(pressed, LAYOUTS)?.id).toBe(id);
  });

  it("do not find a keyboard that we do not have", () => {
    expect(layoutOf(press("ö", "ä", "#"), LAYOUTS)).toBeUndefined();
    expect(layoutOf(press("ñ", "Dead", "ç"), LAYOUTS)).toBeUndefined();
  });

  it("are the ones asked for, in their order", () => {
    expect(isAsked({ code: "KeyK", key: "k" }, 0)).toBe(false);
    expect(isAsked({ code: "Enter", key: "Enter" }, 1)).toBe(false);
    expect(isAsked({ code: "Enter", key: "Enter" }, 2)).toBe(true);
  });

  it("have Enter as the third on American keyboards", () => {
    const written = LAYOUTS.map((one) => [0, 1, 2].map((index) => writtenOn(one, index)));
    expect(written).toEqual([
      [";", "'", undefined],
      ["ò", "à", "ù"],
      [";", "'", undefined],
      [";", "'", "#"],
    ]);
  });
});

const info = (id: string, system: LayoutInfo["system"]) => ({ id, system, name: {}, telling: {} });

describe("the keyboards that a computer may have", () => {
  const ALL = [
    info("it-linux", "linux"),
    info("it-mac", "mac"),
    info("it-windows", "windows"),
    info("uk-mac", "mac"),
    info("uk-windows", "windows"),
    info("us", "any"),
    info("us-mac", "mac"),
    info("us-intl-linux", "linux"),
    info("us-intl-windows", "windows"),
  ];

  it("are one for each family, the guess first", () => {
    expect(layoutsLike("us", ALL, "linux")).toEqual([
      "us",
      "it-linux",
      "uk-windows",
      "us-intl-linux",
    ]);
    expect(layoutsLike("it-mac", ALL, "mac")).toEqual(["it-mac", "uk-mac", "us-mac"]);
  });
});

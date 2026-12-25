import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chordsFor, type Finger, fingerOf } from "../learn/layouts";
import type { Layout } from "../learn/types";
import { across, type Curve, drawingOf, IDLE, keyOf, PARTING, restOf, SIDES, THICK } from "./hands";

const FOLDER = new URL("../../../content/layouts/", import.meta.url);
const layouts = readdirSync(FOLDER)
  .filter((name) => !name.includes("licence"))
  .map((name): Layout => JSON.parse(readFileSync(new URL(name, FOLDER), "utf8")));
const EVERYTHING = Array.from(
  "abcdefghijklmnopqrstuvwxyzàèéìòùÈ0123456789 \n\t\b.,;:!?'\"()-[]{}<>@#€~`\\|/=+*&%$£^_",
);
const italian = layouts.find(({ id }) => id === "it-windows")!;

/** The fingers of each hand in a scene, from the left, thumbs apart. */
function handsIn(drawing: ReturnType<typeof drawingOf>, scene: ReadonlySet<string>): Curve[][] {
  return SIDES.map(({ fingers }) => {
    const on = (code: string) => fingers.some((finger) => finger === fingerOf(code));
    return fingers.map((finger: Finger) => {
      if (!scene.has(`!${finger}`)) return restOf(finger);
      const moving = drawing.striking.filter(
        ({ id }) => scene.has(id) && on(id.split("@")[0] ?? "") && !id.startsWith("AltRight"),
      );
      expect(moving).toHaveLength(1);
      return moving[0]!.curve;
    });
  });
}

describe.each(layouts)("$id", (layout) => {
  const drawing = drawingOf(layout, EVERYTHING);
  const typed = EVERYTHING.filter((character) => chordsFor(layout, character).length > 0);

  it("never lets a finger cross the next one", () => {
    for (const [key, scene] of drawing.scenes)
      for (const fingers of handsIn(drawing, scene))
        for (const [index, finger] of fingers.slice(1).entries()) {
          const before = fingers[index]!;
          const top = Math.max(before[3][1], finger[3][1]);
          for (let y = PARTING; y >= top; y -= 10)
            expect(across(finger, y) - across(before, y), `${key} at ${y}`).toBeGreaterThan(
              THICK / 2,
            );
        }
  });

  it("shows one hand at each side, and the character that has to be typed", () => {
    for (const character of typed)
      for (const chord of chordsFor(layout, character)) {
        const scene = drawing.scenes.get(keyOf(chord));
        const hands = drawing.hands.filter(({ id }) => scene?.has(id));
        expect(hands.map(({ side }) => side).toSorted((a, b) => a - b)).toEqual([0, 1]);
        const letters = drawing.striking.flatMap(({ labels }) => labels);
        const seen = letters.filter(({ id }) => scene?.has(id)).map(({ text }) => text);
        const value = layout.keys[chord.code]?.[(chord.altGr ? 2 : 0) + (chord.shift ? 1 : 0)];
        if (value === undefined) expect(seen).toEqual([]);
        else expect(seen).toEqual([typeof value === "string" ? value : value?.dead]);
      }
  });

  it("keeps the keys apart", () => {
    for (const { place, code } of drawing.letters)
      for (const other of drawing.letters)
        if (other.code !== code)
          expect(Math.hypot(place[0] - other.place[0], place[1] - other.place[1])).toBeGreaterThan(
            60,
          );
  });
});

const top = (known: string) => drawingOf(italian, known).top;
const codes = (known: string) => {
  const { letters, caps, needed } = drawingOf(italian, known);
  return {
    letters: letters.map(({ text }) => text).join(""),
    caps: caps.filter(({ code }) => needed.has(code)).map(({ code }) => code),
  };
};

describe("drawingOf", () => {
  it("leaves the resting thumbs on the space bar, wherever their hand goes", () => {
    for (const { thumb, pose } of drawingOf(italian, EVERYTHING).hands)
      expect(thumb[3][1] + pose[1]).toBe(restOf(4)[3][1]);
  });

  it("starts with the keys where the fingers rest, and adds what is met", () => {
    expect(codes("fj")).toEqual({ letters: "asdfjklò", caps: ["Space"] });
    expect(codes("è1").letters).toBe("asdfjklòè1");
    expect(codes("?").caps).toEqual(["Space", "ShiftLeft", "ShiftRight"]);
    expect(codes("@").caps).toEqual(["Space", "AltRight"]);
  });

  it("names a key by its plain character, whatever comes first", () => {
    expect(codes("?").letters).toContain("?");
    expect(codes("?'").letters).not.toContain("?");
    expect(codes("'?").letters).toContain("'");
    // A finger rests there, so its name was in sight before anybody met the at sign.
    expect(codes("@").letters).toBe("asdfjklò");
  });

  it("has room only for the rows that are needed", () => {
    expect(top("fj")).toBeGreaterThan(top("fjr"));
    expect(top("fjr")).toBe(top("fjrv"));
    expect(top("fjr")).toBeGreaterThan(top("4"));
  });

  it("is ready for the capitals of the letters it knows", () => {
    const { scenes } = drawingOf(italian, "f");
    expect([...scenes.keys()]).toEqual([IDLE, "KeyF", "^KeyF"]);
  });

  it("hides the letters under a finger, and never the ones it does not touch", () => {
    const { scenes } = drawingOf(italian, EVERYTHING);
    const hidden = (key: string) =>
      [...(scenes.get(key) ?? [])].filter((name) => name.startsWith("-")).toSorted();
    expect(hidden("KeyF")).toEqual(["-KeyF", "-KeyV"]);
    expect(hidden("KeyZ")).toEqual(["-KeyZ"]);
    // A finger that leans is wider than it is thick, and the words of the wide keys can be under it too.
    expect(hidden("Digit6")).toContain("-KeyJ");
    expect(hidden("Enter")).toEqual(["-ShiftRight"]);
    expect(hidden(IDLE)).toEqual([]);
  });
});

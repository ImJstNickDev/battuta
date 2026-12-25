import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { ITEMS } from "../game/shop";
import { titleOf } from "./titles";

const FOLDER = "public/looks";

/** The part that `Disc`, `Metronome` or `Plate` takes out of a file. */
const PARTS = [
  ["ball", "look"],
  ["metronome", "arm"],
  ["plate", "look"],
] as const;

const sold = PARTS.flatMap(([kind, part]) =>
  ITEMS.filter(({ slot }) => slot === kind).map(({ id }) => ({ id, part })),
);

test("everything that the shop sells has its drawing", () => {
  const files = readdirSync(FOLDER).filter((file) => /^(ball|metronome|plate)\./u.test(file));
  expect(files.toSorted()).toEqual(sold.map(({ id }) => `${id}.svg`).toSorted());
});

test.each(sold)("the drawing of $id can be used from another page", ({ id, part }) => {
  const drawing = readFileSync(`${FOLDER}/${id}.svg`, "utf8");
  expect(drawing).toContain(`<g id="${part}"`);
  // The policy of the server blocks styles that are written in the page.
  expect(drawing).not.toMatch(/<style|style=/u);
  // Safari takes the light side of a `light-dark()` in another file, whatever the theme of the page.
  // `Plate` works these out before the file asks for them.
  expect(drawing).not.toMatch(/light-dark|var\((?!--(?:band|mark|light|warm|cool)\))/u);
});

test("every title of the shop has its words", () => {
  const titles = ITEMS.filter(({ slot }) => slot === "title").map(({ id }) => id);
  expect(titles.filter((id) => titleOf(id) === "")).toEqual([]);
});

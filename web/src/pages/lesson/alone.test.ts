import { expect, it } from "vitest";
import { leftAlone } from "./alone";

const typed = (count: number, every: number) =>
  Array.from({ length: count }, (_, index) => ({ key: "f", at: index * every, hold: 80 }));

it("a text left after a few letters was left alone", () => {
  expect(leftAlone([], 60)).toBe(true);
  expect(leftAlone(typed(1, 0), 60)).toBe(true);
  expect(leftAlone(typed(9, 300), 60)).toBe(true);
});

it("whoever has typed a part of it was there", () => {
  expect(leftAlone(typed(40, 300), 60)).toBe(false);
});

it("whoever needs four seconds for a letter was there too", () => {
  expect(leftAlone(typed(8, 4000), 30)).toBe(false);
});

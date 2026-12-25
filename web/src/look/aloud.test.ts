import { expect, test } from "vitest";
import { afresh } from "./aloud";

test("the same words are another text every time", () => {
  const texts = ["Wrong key.", "Wrong key.", "Wrong key."];
  const said = texts.map((text, index) => (texts[index] = afresh(text, texts[index - 1] ?? "")));
  expect(said.map((text) => text.trim())).toEqual(["Wrong key.", "Wrong key.", "Wrong key."]);
  expect(said[1]).not.toBe(said[0]);
  expect(said[2]).not.toBe(said[1]);
});

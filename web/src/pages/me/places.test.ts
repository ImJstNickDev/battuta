import { expect, test } from "vitest";
import { m } from "../../paraglide/messages";
import { placeName, trainingOf } from "./places";

test("the place of some pairs has no accents, and its name has them", () => {
  const place = decodeURIComponent(trainingOf("it", ["ch", "hé", "l-"]).replace("/type/", ""));
  expect(place).toBe("pairs:it.ch-h%C3%A9-l-");
  expect(placeName({ place }, undefined)).toBe(m.me_place_pairs({ pairs: "ch, hé, l-" }));
  const words = decodeURIComponent(trainingOf("it", ["sempre", "perché"], "words").slice(6));
  expect(words).toBe("words:it.sempre-perch%C3%A9");
  expect(placeName({ place: words }, undefined)).toBe(
    m.me_place_words({ words: "sempre, perché" }),
  );
});

test("names the lines about looking at the keys, and the test that version 0.9.0 had", () => {
  expect(placeName({ place: "start:it" }, undefined)).toBe(m.me_place_start());
  expect(placeName({ place: "start:it.covered" }, undefined)).toBe(m.me_place_covered());
  expect(placeName({ place: "test:60s.sentences" }, undefined)).toBe(m.me_place_test());
  const before = placeName({ place: "test:60s.sentences.covered" }, undefined);
  expect(before).toBe(m.me_place_test_covered());
});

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

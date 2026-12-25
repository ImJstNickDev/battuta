import { expect, test } from "vitest";
import { m } from "../../paraglide/messages";
import { placeName, trainingOf } from "./places";

test("the place of some pairs has no accents, and its name has them", () => {
  const place = decodeURIComponent(trainingOf("it", ["ch", "hé", "l-"]).replace("/type/", ""));
  expect(place).toBe("pairs:it.ch-h%C3%A9-l-");
  expect(placeName({ place }, undefined)).toBe(m.me_place_pairs({ pairs: "ch, hé, l-" }));
});

import { expect, it } from "vitest";
import { vowelIn } from "./numbers";

it("knows which numbers Italian says with a vowel first", () => {
  for (const text of ["8 gennaio", "11 marzo", "82%", "8,5%", "11.000", "800"])
    expect(vowelIn(text), text).toBe("yes");
  for (const text of ["1 marzo", "18 marzo", "10%", "110", "28 luglio", "61%"])
    expect(vowelIn(text), text).toBe("no");
});

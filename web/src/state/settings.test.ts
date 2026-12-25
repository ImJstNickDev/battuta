import { describe, expect, it } from "vitest";
import { settingsIn } from "./settings";

const fingers = (value: unknown) => settingsIn(new Map([["fingers", value]])).fingers;

describe("the fingers that are not used", () => {
  it("takes any of them, as long as one can strike the keys", () => {
    expect(fingers([1])).toEqual([1]);
    expect(fingers([0, 1, 2, 3, 4, 5, 6, 7, 8])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("believes nothing else", () => {
    for (const value of [[0, 1, 2, 3, 6, 7, 8, 9], [10], ["1"], [0.5], 1, null, "1"])
      expect(fingers(value), JSON.stringify(value)).toEqual([]);
  });
});

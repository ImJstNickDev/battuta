import { describe, expect, it } from "vitest";
import { scoreOf } from "../../engine/replay";
import { laneFor, Rainfall } from "./rainfall";

it("keeps what was typed so that its score can be worked out again", () => {
  const rain = new Rainfall(300);
  let time = 5000;
  const type = (keys: string, wanted: string) => {
    Array.from(keys).forEach((key, index) => {
      rain.press(key, wanted[index] ?? "", (time += 200), time);
      rain.lift(time, 70.4);
    });
  };
  type("sole", "sole");
  rain.leave();
  // A slip in the middle, and the right letter after it.
  type("lxuna", "luuna");
  rain.leave();
  // It touches the ground while the same letter is pressed twice: only what was right stays.
  type("caa", "cas");
  rain.leave();
  type("neve", "neve");
  rain.leave();
  expect(rain.lines).toEqual(["sole", "luna", "ca", "neve"]);
  expect(rain.strokes[0]).toEqual({ key: "s", at: 0, hold: 70 });
  const score = scoreOf(rain.lines.join(""), "stop", rain.strokes, "");
  expect(score).toMatchObject({ typed: 14, right: 13, kept: 14 });
  expect(rain.rhythm).toBeLessThan(300);
});

describe("the lane of a new word", () => {
  const word = { width: 100, time: 4000, near: 0.2 };
  const other = { left: 0, right: 150, wait: 0, time: 5000, turn: 0 };

  it("is the first one that is free", () => {
    const others = [{ ...other, passed: 1000 }];
    expect(laneFor([50, 150, 300], word, others)).toMatchObject({ turn: 1, wait: 0, time: 4000 });
    expect(laneFor([50], word, [])).toMatchObject({ turn: 0, wait: 0, time: 4000 });
  });

  it("never brings it to the word before", () => {
    for (const passed of [0, 400, 2500, 4900]) {
      const { wait, time } = laneFor([50], word, [{ ...other, passed }]);
      const behind = (after: number) => (passed + after) / other.time - (after - wait) / time;
      expect(behind(wait)).toBeGreaterThanOrEqual(0.2 - 1e-9);
      expect(behind(other.time - passed)).toBeGreaterThanOrEqual(0.2 - 1e-9);
      expect(time).toBeGreaterThanOrEqual(word.time);
    }
  });
});

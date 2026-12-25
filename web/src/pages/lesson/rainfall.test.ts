import { expect, it } from "vitest";
import { scoreOf } from "../../engine/replay";
import { Rainfall } from "./rainfall";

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

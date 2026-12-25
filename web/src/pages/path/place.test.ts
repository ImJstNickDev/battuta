import { describe, expect, it } from "vitest";
import { cameFrom, type Spot } from "./place";

const spot = (unit: number, place: string, way = "it"): Spot => ({ way, unit, place });
const PLACES = ["stop:it.fj.1", "stop:it.fj.2", "review:it.fj.1", "stop:it.fj.3"];

describe("where the ball jumps from", () => {
  const now = spot(1, "stop:it.fj.3");

  it("goes on from the stop where it stood, also past a review that was added", () => {
    expect(cameFrom(spot(1, "stop:it.fj.2"), now, PLACES)).toBe(1);
  });

  it("comes in from the edge when a unit opens", () => {
    expect(cameFrom(spot(1, "stop:it.fj.3"), spot(2, "stop:it.dk.1"), ["stop:it.dk.1"])).toBe(-1);
  });

  it("stays on a first visit, after a stop done again, and after a change of way", () => {
    expect(cameFrom(undefined, now, PLACES)).toBeUndefined();
    expect(cameFrom(now, now, PLACES)).toBeUndefined();
    expect(cameFrom(spot(1, "stop:en.fj.2", "en"), now, PLACES)).toBeUndefined();
  });

  it("never jumps back", () => {
    expect(cameFrom(now, spot(1, "review:it.fj.1"), PLACES)).toBeUndefined();
    expect(cameFrom(spot(4, "stop:it.gh.1"), now, PLACES)).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import type { Person } from "../../api/generated/Person";
import type { Runner } from "../../api/generated/Runner";
import { reachedAt, seenBy } from "./duels";
import { flight, HOLE, roomFor, seen, sizeOf } from "./flight";
import { placeNow, ranked, told } from "./race";

const person = (name: string): Person => ({
  name,
  ball: "plain",
  colours: "plain",
  title: "",
  plate: "plain",
});

describe("who is seen on the steps", () => {
  it("shows everybody when there is room", () => {
    expect(seen(3, 1, 9)).toEqual([0, 1, 2]);
  });
  it("shows the first ones, and you with your neighbours", () => {
    expect(seen(50, 39, 9)).toEqual([0, 1, 2, 3, 4, HOLE, 38, 39, 40]);
    expect(seen(50, 49, 9)).toEqual([0, 1, 2, 3, 4, 5, HOLE, 48, 49]);
  });
  it("leaves nobody out twice when you are near the first ones", () => {
    expect(seen(50, 8, 9)).toEqual([0, 1, 2, 3, 4, HOLE, 7, 8, 9]);
    expect(seen(50, 7, 9)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, HOLE]);
    expect(seen(50, -1, 4)).toEqual([0, 1, 2, HOLE]);
  });
  it("always shows the first one and you", () => {
    for (let room = 3; room < 12; room++)
      for (let mine = 0; mine < 50; mine++) {
        const shown = seen(50, mine, room);
        expect(shown).toHaveLength(room);
        expect(shown).toEqual(expect.arrayContaining([0, mine]));
        expect(new Set(shown).size).toBe(room);
      }
  });
});

describe("the steps of a flight", () => {
  const stages = [
    { width: 1440, height: 828, margin: 63, d: 1.1 },
    { width: 1280, height: 568, margin: 56, d: 0.79 },
    { width: 390, height: 520, margin: 20, d: 0.72 },
    { width: 320, height: 420, margin: 20, d: 0.72 },
  ];
  it("keeps every ball and every name in the window", () => {
    for (const stage of stages) {
      const size = sizeOf(stage);
      const room = roomFor(stage, size);
      for (let count = 1; count <= room; count++)
        for (const { top } of flight(count, stage, size)) {
          expect(top[0] + size.ball / 2).toBeLessThanOrEqual(stage.width);
          expect(-top[1] + size.ball).toBeLessThanOrEqual(stage.height);
          expect(top[0] - size.ball / 2 - 12 - 0.9 * size.label).toBeGreaterThanOrEqual(0);
        }
    }
  });
});

describe("a challenge at a distance", () => {
  const row = { code: "a", at: 0, from: person("Marta"), to: person("Luca"), language: "it" };
  it("is told from the side of who looks", () => {
    expect(seenBy({ ...row, mine: true, speeds: [200, 180] })).toMatchObject({
      state: "won",
      mine: 200,
      other: { name: "Luca" },
    });
    expect(seenBy({ ...row, mine: false, speeds: [200, 180] })).toMatchObject({
      state: "lost",
      mine: 180,
      other: { name: "Marta" },
    });
    expect(seenBy({ ...row, mine: false, speeds: null }).state).toBe("answer");
  });
  it("knows where the ghost is", () => {
    const ghost = [0, 100, 250, 250, 400];
    expect([-1, 0, 99, 100, 250, 1000].map((time) => reachedAt(ghost, time))).toEqual([
      0, 1, 1, 2, 4, 5,
    ]);
  });
});

const runner = (id: number, more: Partial<Runner> = {}): Runner => ({
  id,
  person: person(`n${id}`),
  at: 0,
  place: null,
  speed: null,
  accuracy: null,
  here: true,
  ...more,
});

describe("a live race", () => {
  const room = {
    type: "room",
    me: 2,
    host: 1,
    state: "waiting",
    language: "it",
    lines: [],
    runners: [runner(1), runner(2)],
  } as const;

  it("starts when the count is over, also for who comes back in the middle", () => {
    let race = told(undefined, { ...room, runners: [...room.runners], lines: [] }, 10);
    race = told(
      race,
      { ...room, state: "counting", lines: ["a"], runners: [...room.runners] },
      990,
    );
    expect(race?.start).toBe(Number.POSITIVE_INFINITY);
    race = told(race, { type: "count", wait: 3000 }, 1000);
    expect(race).toMatchObject({ state: "counting", start: 4000 });
    // Somebody comes in during the count: it goes on.
    race = told(
      race,
      { ...room, state: "counting", lines: ["a"], runners: [...room.runners] },
      2000,
    );
    expect(race?.start).toBe(4000);
    race = told(race, { type: "move", id: 1, at: 12 }, 5000);
    expect(race?.runners[0]?.at).toBe(12);
    race = told(
      race,
      { ...room, state: "running", lines: ["a"], runners: [...(race?.runners ?? [])] },
      9000,
    );
    expect(race).toMatchObject({ state: "running", start: 4000 });
  });
  it("puts who has finished before who is only ahead", () => {
    const runners = [
      runner(1, { at: 90 }),
      runner(2, { at: 40, place: 2 }),
      runner(3, { at: 95, place: 1 }),
    ];
    expect(ranked(runners).map(({ id }) => id)).toEqual([3, 2, 1]);
    expect(placeNow(runners, 1)).toBe(3);
  });
});

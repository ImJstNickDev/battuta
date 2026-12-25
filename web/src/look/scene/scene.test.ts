import { describe, expect, test } from "vitest";
import { ITEMS } from "../../game/shop";
import type { Party } from "../parties/party";
import type { Point } from "../stairs";
import type { Trail } from "../trails/trail";
import { jumping } from "./jump";
import { GROWN, type Piece } from "./pieces";

const named = <Look>(slot: string, files: Record<string, Look>) =>
  Object.entries(files).map(
    ([path, look]) => [`${slot}.${/(\w+)\.ts$/u.exec(path)?.[1] ?? ""}`, look] as const,
  );
const trails = named(
  "trail",
  import.meta.glob<Trail>(["../trails/*.ts", "!**/{trail,index}.ts"], {
    import: "default",
    eager: true,
  }),
);
const parties = named(
  "party",
  import.meta.glob<Party>(["../parties/*.ts", "!**/party.ts"], { import: "default", eager: true }),
);

const moments = Array.from({ length: 101 }, (_, index) => index / 100);
const seen = ({ w, h, fade = 1 }: Piece) => fade > 0 && Math.abs(w) > 0.5 && Math.abs(h) > 0.5;
const sound = (pieces: readonly Piece[]) =>
  pieces.every(({ x, y, w, h, turn = 0, lean = 0, fade = 1 }) =>
    [x, y, w, h, turn, lean, fade].every(Number.isFinite),
  );

test.each([
  ["trail", trails],
  ["party", parties],
])("the shop sells every %s that is drawn, and no other", (slot, looks) => {
  const sold = ITEMS.filter((item) => item.slot === slot).map(({ id }) => id);
  expect(looks.map(([id]) => id).toSorted()).toEqual(sold.toSorted());
});

describe.each(trails)("%s", (_, { jump, draw }) => {
  const [from, to]: [Point, Point] = [
    [70, -70],
    [290, -135],
  ];
  const at = (share: number) => jumping(jump).during(from, to, 96, share);

  test("starts and lands where every jump does, without a leap on the way", () => {
    for (const [share, place] of [
      [0, from],
      [1, to],
    ] as const) {
      expect(at(share)[0]).toBeCloseTo(place[0]);
      expect(at(share)[1]).toBeCloseTo(place[1]);
    }
    for (const share of moments.slice(1)) {
      const [[ax, ay], [bx, by]] = [at(share - 0.01), at(share)];
      expect(Math.hypot(bx - ax, by - ay)).toBeLessThan(20);
    }
  });

  test("draws its line up to where the ball is", () => {
    for (const share of [0.5, 1]) {
      const end = jumping(jump)
        .trace(from, to, 96, share)
        .split(/[A-Z ]/u)
        .slice(-2)
        .map(Number);
      expect(end[0]).toBeCloseTo(at(share)[0], 0);
      expect(end[1]).toBeCloseTo(at(share)[1], 0);
    }
  });

  test.runIf(draw)("has the same pieces all the time, and leaves nothing", () => {
    const frames = moments.map((share) => draw?.(2 * share, at) ?? []);
    expect(new Set(frames.map(({ length }) => length)).size).toBe(1);
    expect(frames.every(sound)).toBe(true);
    expect(frames.some((pieces) => pieces.some(seen))).toBe(true);
    expect(frames[0]?.filter(seen)).toEqual([]);
    expect(draw?.(1.72, at).filter(seen)).toEqual([]);
  });
});

test("the kangaroo takes its little hops on the step where it is", () => {
  const { jump } = Object.fromEntries(trails)["trail.kangaroo"] ?? {};
  // Half of a narrow step is a sixth of the way to the middle of a wide one.
  const grounded = moments.flatMap((share) => {
    const [across, climb] = jump?.(share) ?? [1, 1];
    return climb === 0 ? [across] : [];
  });
  expect(Math.max(...grounded)).toBeLessThanOrEqual(1 / 6);
});

test("no domino lies beyond the white step", () => {
  const pieces = Object.fromEntries(parties)["party.dominoes"]?.draw(1, "") ?? [];
  for (const { x, h } of pieces) expect(x + h / 2).toBeLessThan(235);
});

describe.each(parties)("%s", (_, { time, grown, best = 1, ball, draw }) => {
  const line = "il gatto dorme sul tetto della casa";

  test("is over within two seconds, and the ball has the points before", () => {
    expect(time).toBeLessThanOrEqual(2000);
    expect(grown).toBeLessThan(0.9);
    expect(best).toBeGreaterThanOrEqual(grown);
  });

  test("begins where the ball has landed", () => {
    const { x = 0, y = 0 } = ball?.(0) ?? {};
    expect([Math.abs(x), Math.abs(y)]).toEqual([0, 0]);
  });

  test("has the same pieces all the time, all of them in its room", () => {
    const frames = moments.map((now) => draw(now, line));
    expect(new Set(frames.map(({ length }) => length)).size).toBe(1);
    expect(frames.every(sound)).toBe(true);
    for (const { x, y } of frames.flat().filter(seen)) {
      expect(Math.abs(x)).toBeLessThanOrEqual(235);
      expect(y).toBeGreaterThan(-440);
    }
  });

  test.each([best, 1])("covers no point once it is still, at %d", (moment) => {
    const { x = 0, y = 0 } = ball?.(moment) ?? {};
    const before = draw(moment, line).filter((piece) => piece.front && seen(piece));
    for (const piece of before) {
      // At the height of its middle, a leaning piece stands where its own middle is.
      const slope = (5 / 12) * (y - GROWN - piece.y);
      const beside = Math.abs(piece.x + slope - x) - Math.abs(piece.w) / 2;
      const apart = Math.abs(piece.y - (y - GROWN)) - Math.abs(piece.h) / 2;
      // On most balls the points stand across the foot, and are wider than the ball.
      expect(beside > 110 || apart >= GROWN - 4).toBe(true);
    }
  });
});

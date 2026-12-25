import { readFileSync } from "node:fs";
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";
import { nameOf, STANDINGS } from "../game/ranks";
import type { Standing } from "../game/types";
import Emblem from "./Emblem.svelte";
import { drawingOf, LAST, TONES } from "./emblems";

const css = readFileSync(`${import.meta.dirname}/colours/plain.css`, "utf8");

/** WCAG 2. */
const light = (colour: string) => {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(colour.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
};
const contrast = (one: string, other: string) => {
  const [a, b] = [light(one), light(other)];
  return Math.max(a, b) / Math.min(a, b);
};

/** The two values of `light-dark(…)`. */
const both = (value = "") => value.match(/#[\da-f]{6}/gu) ?? [];

const grounds = ["sky", "pink", "mint", "lilac", "lime"].map(
  (name) =>
    [name, both(new RegExp(`\\.${name} \\{\\s*--ground: ([^;]+)`, "u").exec(css)?.[1])] as const,
);

test("every standing has a drawing of its own", () => {
  const drawings = STANDINGS.map((standing) => JSON.stringify(drawingOf(standing)));
  expect(STANDINGS).toHaveLength(22);
  expect(new Set(drawings).size).toBe(22);
});

test.each(STANDINGS)("nothing is outside the square: $rank $division", (standing) => {
  for (const { kind, d } of drawingOf(standing)) {
    if (kind === "ground") continue;
    const corners = [...d.matchAll(/M([^Mz]+)z/gu)].flatMap(([, points = ""]) => {
      const [x = 0, y = 0, radius = 0] = points.split(/[ a]/u).map(Number);
      // The ball starts from its top.
      return points.includes("a")
        ? [x - radius, y, x + radius, y + 2 * radius]
        : points.split(" ").map(Number);
    });
    expect(corners.length).toBeGreaterThan(3);
    expect(Math.min(...corners), kind).toBeGreaterThanOrEqual(0);
    expect(Math.max(...corners), kind).toBeLessThanOrEqual(96);
  }
});

/** What moves for who arrives at Andante 2. */
const moves = (from?: Standing) => {
  const props = { standing: { rank: 2, division: 1 }, size: 84, from };
  return /\b(built|grown)\b/u.exec(render(Emblem, { props }).body)?.[0];
};

test("only what is new is built", () => {
  expect(moves({ rank: -1, division: 0 })).toBe("built");
  expect(moves({ rank: 1, division: 2 })).toBe("built");
  expect(moves({ rank: 2, division: 0 })).toBe("grown");
  // The same place, or a lower one than before: nothing to celebrate.
  expect(moves({ rank: 2, division: 1 })).toBeUndefined();
  expect(moves({ rank: 2, division: 2 })).toBeUndefined();
  expect(moves({ rank: 3, division: 0 })).toBeUndefined();
  expect(moves()).toBeUndefined();
});

test("it is hidden from who listens, unless it has a name", () => {
  const props = { standing: { rank: 2, division: 1 }, size: 84 };
  expect(render(Emblem, { props }).body).toContain('aria-hidden="true"');
  const named = render(Emblem, { props: { ...props, label: "Andante 2" } }).body;
  expect(named).toContain('aria-label="Andante 2"');
  expect(named).not.toContain('aria-hidden="true"');
});

describe.each(["light", "dark"])("%s", (theme) => {
  const at = theme === "dark" ? 1 : 0;
  const white = both(TONES[8])[at] ?? "";

  test.each(STANDINGS.filter(({ division }) => division === 0).map((one) => [nameOf(one), one]))(
    "%s is in sight on every ground",
    (_, { rank }) => {
      const tone = both(TONES[rank])[at] ?? "";
      for (const [name, ground] of grounds)
        expect(contrast(tone, ground[at] ?? ""), name).toBeGreaterThanOrEqual(3);
      if (rank !== LAST) expect(contrast(tone, white), "its blocks").toBeGreaterThanOrEqual(3);
    },
  );
});

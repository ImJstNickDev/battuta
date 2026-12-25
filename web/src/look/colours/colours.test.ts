import { globSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { describe, expect, test } from "vitest";
import { ITEMS } from "../../game/shop";

const HERE = import.meta.dirname;
const SETS = globSync(`${HERE}/*.css`).map(
  (path) => [basename(path, ".css"), readFileSync(path, "utf8")] as const,
);
const common = ["plain.css", "../theme.css"]
  .map((file) => readFileSync(`${HERE}/${file}`, "utf8"))
  .join("");
const GROUNDS = ["sky", "pink", "mint", "lilac", "lime", "sun"] as const;

type Rgb = readonly [number, number, number];
/** The tokens of one ground, in one theme. */
type Tokens = Readonly<Record<string, string>>;

const linear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const rgb = (colour: string): Rgb => {
  if (!/^#[\da-f]{6}$/u.test(colour)) throw new Error(`not a colour: ${colour}`);
  const part = (at: number) => linear(Number.parseInt(colour.slice(at, at + 2), 16) / 255);
  return [part(1), part(3), part(5)];
};

/** WCAG 2. */
const light = (colour: string) => {
  const [r, g, b] = rgb(colour);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
};
const contrast = (one: string, other: string) => {
  const [a, b] = [light(one), light(other)];
  return Math.max(a, b) / Math.min(a, b);
};

/** What the eyes make of a colour: all of them, without the red cones, without the green ones. */
const EYES: readonly (readonly [Rgb, Rgb, Rgb])[] = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  // Machado, Oliveira and Fernandes, 2009.
  [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
];
const times = ([a, b, c]: Rgb, [x, y, z]: Rgb) => a * x + b * y + c * z;
/** Oklab, where the same distance is the same difference for the eyes. */
const seen = (colour: string, [r, g, b]: readonly [Rgb, Rgb, Rgb]): Rgb => {
  const sees = (row: Rgb) => Math.min(1, Math.max(0, times(row, rgb(colour))));
  const now: Rgb = [sees(r), sees(g), sees(b)];
  const cones: Rgb = [
    Math.cbrt(times([0.4122214708, 0.5363325363, 0.0514459929], now)),
    Math.cbrt(times([0.2119034982, 0.6806995451, 0.1073969566], now)),
    Math.cbrt(times([0.0883024619, 0.2817188376, 0.6299787005], now)),
  ];
  return [
    times([0.2104542553, 0.793617785, -0.0040720468], cones),
    times([1.9779984951, -2.428592205, 0.4505937099], cones),
    times([0.0259040371, 0.7827717662, -0.808675766], cones),
  ];
};
/**
 * What anybody would call red. Pink and orange, on its two sides, are not, and the pale rose that
 * everybody has is too grey for it.
 */
const isRed = (colour: string) => {
  const [, a, b] = seen(colour, EYES[0]!);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  return hue > 5 && hue < 45 && Math.hypot(a, b) > 0.09;
};
/** How far apart two colours are, for the eyes that see them closest. */
const apart = (one: string, other: string, all = EYES) =>
  Math.min(
    ...all.map((eyes) => {
      const [a, b] = [seen(one, eyes), seen(other, eyes)];
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }),
  );

/** Reads what a rule for one class gives to the tokens, later ones over earlier ones. */
function read(css: string, name: string, dark: boolean): Tokens {
  const tokens: Record<string, string> = {};
  for (const [, selectors = "", body = ""] of css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
    if (!selectors.split(",").some((one) => one.trim().endsWith(`.${name}`))) continue;
    for (const [, token = "", value = ""] of body.matchAll(/--([\w-]+):\s*([^;]+);/gu)) {
      const both = /^light-dark\((.+), (.+)\)$/u.exec(value);
      tokens[token] = both?.[dark ? 2 : 1] ?? value;
    }
  }
  return tokens;
}

/** Without the rules for forced colours, where the system chooses. */
const base = common.slice(0, common.indexOf("@media (forced-colors"));

/** The value of a token on a page with that ground. */
function tokensOf(css: string, ground: string, dark: boolean): (token: string) => string {
  const tokens: Tokens = Object.assign(
    {},
    ...["battuta", ground].flatMap((name) => [read(base, name, dark), read(css, name, dark)]),
  );
  return (token) => {
    const value = tokens[token] ?? `no --${token}`;
    return value === "var(--ground)" ? (tokens["ground"] ?? value) : value;
  };
}

const plates = readFileSync(`${HERE}/../Plate.svelte`, "utf8");

/** `color-mix(in srgb, one, other share%)`. */
const mix = (_: string, one: string, other: string, share: string) =>
  `#${[1, 3, 5]
    .map((at) => {
      const [a = 0, b = 0] = [one, other].map((c) => Number.parseInt(c.slice(at, at + 2), 16));
      return Math.round(a + ((b - a) * Number(share)) / 100)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;

/** The colours that `Plate` makes for a row, `plate` or `me`, out of the tokens of the page. */
function platesOf(row: string, tokens: (token: string) => string, dark: boolean): string[] {
  const [, rule = ""] = new RegExp(`\\.${row} \\{([^}]*--band[^}]*)\\}`, "u").exec(plates) ?? [];
  return Array.from(rule.matchAll(/--[\w-]+: ([^;]+);/gu), ([, value = ""]) => {
    let [before, now] = ["", value.replace(/\s+/gu, " ")];
    // From the inside out.
    while (now !== before) {
      before = now;
      now = now
        .replace(/var\(--([\w-]+)\)/gu, (__, token: string) => tokens(token))
        .replace(/light-dark\( ?([^(),]+), ([^(), ]+) ?\)/gu, dark ? "$2" : "$1")
        .replace(/color-mix\(in srgb, (#\w{6}), (#\w{6}) (\d+)%\)/gu, mix);
    }
    return now;
  });
}

test("every set of the shop has its colours", () => {
  const sold = ITEMS.filter(({ slot }) => slot === "colours").map(({ id }) => id);
  expect(SETS.map(([name]) => (name === "plain" ? name : `colours.${name}`)).toSorted()).toEqual(
    [...sold, "plain"].toSorted(),
  );
});

const namesOf = (css: string) => css.match(/--[\w-]+(?=:)/gu) ?? [];

test("what a set can change has a value in the common one", () => {
  // The shop shows a set over those rules: what is missing there would be that of the set worn.
  const plain = namesOf(SETS.find(([name]) => name === "plain")?.[1] ?? "");
  for (const [name, css] of SETS) expect(plain, name).toEqual(expect.arrayContaining(namesOf(css)));
});

describe.each(SETS)("%s", (name, css) => {
  describe.each(["light", "dark"])("%s", (theme) => {
    const grounds = GROUNDS.map(
      (ground) => [ground, tokensOf(css, ground, theme === "dark")] as const,
    );
    /** Two tokens of the same page, on every ground. */
    const check = (
      how: (one: string, other: string) => number,
      one: string,
      other: string,
      least: number,
    ) => {
      for (const [ground, tokens] of grounds)
        expect(how(tokens(one), tokens(other)), `${one} and ${other}, ${ground}`).toBeGreaterThan(
          least,
        );
    };

    test("every word can be read", () => {
      // The text to type, on the white line and below it.
      check(contrast, "on-strike", "strike", 7);
      check(contrast, "ink", "ground", 7);
      check(contrast, "you-on-strike", "strike", 4.5);
      check(contrast, "ink", "later", 4.5);
      check(contrast, "on-done", "done", 4.5);
      check(contrast, "on-you", "you", 4.5);
    });

    test.each([
      ["plate", "ink"],
      ["me", "on-you"],
    ])("a name can be read over every plate, %s", (row, words) => {
      for (const [ground, tokens] of grounds) {
        const colours = platesOf(row, tokens, theme === "dark");
        expect(colours).toHaveLength(5);
        for (const colour of colours)
          expect(contrast(tokens(words), colour), `${colour}, ${ground}`).toBeGreaterThan(4.5);
      }
    });

    test("you are in sight everywhere", () => {
      check(contrast, "you", "ground", 3);
      check(contrast, "you", "later", 2);
      check(contrast, "you", "done", 1.75);
      check(contrast, "you", "strike", 1.75);
      check(apart, "you", "done", 0.14);
      check(apart, "you", "ink", 0.14);
      // The finger that strikes, over the ones that rest; and those, over the page and the keys.
      check(contrast, "you", "hand", 2.3);
      check(apart, "hand", "ground", 0.04);
      check(apart, "hand", "later", 0.02);
    });

    test("done, now, later and wrong are four things", () => {
      check(contrast, "strike", "ground", 1.2);
      check(contrast, "ground", "later", 1.24);
      check(contrast, "later", "done", 1.35);
      check(contrast, "wrong", "done", 2.9);
      // It is underlined too, but its colour alone has to be enough.
      check(apart, "wrong", "on-done", 0.035);
      check((one, other) => apart(one, other, EYES.slice(0, 1)), "wrong", "on-done", 0.11);
    });

    test("nothing is red but a mistake", () => {
      for (const [ground, tokens] of grounds)
        for (const token of ["ground", "later", "done", "hand"])
          expect(isRed(tokens(token)), `${token}, ${ground}: ${tokens(token)}`).toBe(false);
    });

    // The colours of everybody came first, and without the green cones two of them look alike.
    test.skipIf(name === "plain")("no two grounds look alike", () => {
      for (const [index, [one, tokens]] of grounds.entries())
        for (const [other, others] of grounds.slice(index + 1))
          expect(apart(tokens("ground"), others("ground")), `${one} and ${other}`).toBeGreaterThan(
            theme === "dark" ? 0.03 : 0.045,
          );
    });
  });
});

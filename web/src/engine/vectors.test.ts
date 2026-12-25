/**
 * The examples that the engine in Rust has to agree with: `shared/vectors/typing.json`. When the
 * rules change on purpose, this writes them again:
 *
 *   pnpm --filter @battuta/web test src/engine/vectors.test.ts -u
 */
import { expect, it } from "vitest";
import { ERASE, ERASE_WORD, type Glue, type Manner, type Stroke } from "../model";
import { replay, scoreOf } from "./replay";
import { below, codeOf, mess, pick, randomFrom, SLIPS, slip, textOf, timed } from "./typist";
import { characters } from "./typing";

interface Case {
  readonly name: string;
  readonly text: string;
  readonly manner: Manner;
  readonly glue: Glue;
  readonly strokes: readonly Stroke[];
}

/** `<` is Backspace and `«` erases a word. */
const keysOf = (keys: string) =>
  characters(keys).map((key) => (key === "<" ? ERASE : key === "«" ? ERASE_WORD : key));

const GATTO = "il gatto dorme";
const FAR = "la strada bella del mondo";
const CODE = "if a:\n  b\n\n    c = 1;\n  d";

/** One for every rule, written by hand. */
const RULES: [name: string, manner: Manner, text: string, keys: string, glue?: Glue][] = [
  ["nothing typed", "stop", GATTO, ""],
  ["nothing to type", "flow", "", "a<"],
  ["no mistake", "stop", GATTO, GATTO],
  ["the ball waits", "stop", "gatto", "gsdatto"],
  ["left while the ball waits", "stop", "gatto", "gsd"],
  ["Backspace has no use", "stop", "gatto", "ga<<«tto"],
  ["presses after the end", "stop", "ok", "okk <"],
  ["an accent in two parts", "stop", "perche\u0301 e\u0300", "perché è"],
  ["a sign made of several", "stop", "ok 👍🏽 è", "ok 👍🏽 è"],
  ["Enter is as good as the space", "stop", "il gatto", "il\ngatto"],
  ["a line feed in prose is a space", "flow", "il\ngatto", "il gatto"],
  ["the word starts again", "word", "il gatto", "il gaxgatto"],
  ["a letter wrong only at the second strike", "word", "il gatto", "il gaxgxgatto"],
  ["the first letter of a word", "word", "il gatto", "il xgatto"],
  ["the space after a word", "word", "il gatto", "ilgil gatto"],
  ["Backspace stays inside the word", "word", "il gatto", "il ga<<<gatto"],
  ["a word erased stays inside the word", "word", "il gatto", "il gat««gatto"],
  ["a letter skipped", "flow", GATTO, "il gtto dorme"],
  ["a letter added", "flow", GATTO, "il gxatto dorme"],
  ["another letter", "flow", GATTO, "il gstto dorme"],
  ["two letters swapped", "flow", GATTO, "il gtato dorme"],
  ["the space and a letter swapped", "flow", GATTO, "ilg atto dorme"],
  ["one of a pair skipped", "flow", GATTO, "il gato dorme"],
  ["one too many in a pair", "flow", GATTO, "il gattto dorme"],
  ["two letters skipped", "flow", GATTO, "il gto dorme"],
  ["three letters skipped", "flow", GATTO, "il go dorme"],
  ["two letters added", "flow", GATTO, "il gxyatto dorme"],
  ["the space skipped", "flow", GATTO, "ilgatto dorme"],
  ["the space twice", "flow", GATTO, "il  gatto dorme"],
  ["a space inside a word", "flow", GATTO, "il ga tto dorme"],
  ["the end of a word missing", "flow", GATTO, "il gat dorme"],
  ["a letter before the space", "flow", GATTO, "il gattox dorme"],
  ["a short word cut", "flow", "per te di me", "per t di me"],
  ["a repeated group cut", "flow", "la mamma va", "la mama va"],
  ["a repeated group too long", "flow", "una banana gialla", "una bananana gialla"],
  ["a repeated word cut", "flow", "non non non so", "non on non so"],
  ["a repeated word skipped", "flow", "non non non so", "non non so"],
  ["the last word, one skipped", "flow", GATTO, "il gatto dore"],
  ["the last word, one added", "flow", GATTO, "il gatto dorxme"],
  ["the last letter", "flow", GATTO, "il gatto dormr"],
  ["a word skipped", "flow", "il gatto dorme bene oggi", "il dorme bene oggi"],
  ["rubbish", "flow", GATTO, "il qwhjkzxv"],
  ["rubbish, then the word again", "flow", GATTO, "il qwhjkzxvgatto dorme"],
  ["long rubbish, then on from there", "flow", GATTO, `il ${"x".repeat(24)}to dorxe`],
  ["rubbish found far ahead", "flow", FAR, `la qwxqwxqwxqwxqwxqwx${FAR}`],
  ["a line skipped", "flow", `${FAR}, il gatto dorme bene`, "la gatto dorme bene"],
  ["a hammer on the space bar", "flow", GATTO, "          "],
  ["one letter corrected", "flow", GATTO, "il gx<atto dorme"],
  ["noticed two letters later", "flow", GATTO, "il gxat<<<atto dorme"],
  ["noticed after a skip", "flow", GATTO, "il gtt<<atto dorme"],
  ["Backspace stops at a realignment", "flow", GATTO, "il gtto d<<<<dorme"],
  ["a Backspace that did nothing", "flow", "di la non.", "dik << la non."],
  ["forgiven, then wrong again", "flow", "la strada bella", "la sra<<txada<<<<rada"],
  ["a word erased", "flow", GATTO, "il gaxxo«gatto dorme"],
  ["Backspace at the beginning", "flow", GATTO, "<«il"],
  ["the indentation is skipped", "stop", CODE, "if a:\nb\n\nc = 1;\nd", "\n"],
  ["code that begins with an empty line", "stop", "\n  a", "\na", "\n"],
  ["Enter is wanted in code", "stop", CODE, "if a: \nb", "\n"],
  ["the end of a line missing", "flow", CODE, "if a:\nb\n\nc = 1\nd", "\n"],
  ["back over the indentation", "flow", CODE, "if a:\n<<:\nb", "\n"],
  ["a line of code starts again", "word", CODE, "if a:\nx", "\n"],
  ["the rain has no spaces", "stop", "sole\nluna", "soleluna", ""],
];

function cases(): Case[] {
  const random = randomFrom(20_261_225);
  const some = RULES.map(([name, manner, text, keys, glue = " "]): Case => ({
    name,
    text,
    manner,
    glue,
    strokes: timed(random, keysOf(keys)),
  }));
  some.push({
    name: "a long pause, and tenths of a millisecond",
    text: "il gatto",
    manner: "stop",
    glue: " ",
    strokes: [
      { key: "i", at: 0, hold: 80.1 },
      { key: "l", at: 100.1, hold: 0 },
      { key: " ", at: 5100.1, hold: 90 },
      { key: "g", at: 10_100.2, hold: 70.7 },
      { key: "a", at: 10_200.3, hold: 70 },
    ],
  });
  for (const kind of SLIPS) {
    for (let person = 0; person < 6; person++) {
      const text = textOf(random, 3 + below(random, 6));
      const strokes = timed(random, slip(random, text, kind), 1);
      some.push({ name: `slip: ${kind}`, text, manner: "flow", glue: " ", strokes });
    }
  }
  for (let person = 0; person < 64; person++) {
    const code = person % 4 === 3;
    const text = code ? codeOf(random, 2 + below(random, 3)) : textOf(random, 3 + below(random, 6));
    const plain = text.replaceAll(/^ +/gmu, "");
    const keys = mess(random, plain, pick(random, [0.05, 0.1, 0.3]));
    // Some leave before the end.
    const end = person % 5 === 4 ? Math.ceil(keys.length / 2) : keys.length;
    some.push({
      name: "mess",
      text,
      manner: person % 2 ? "flow" : pick(random, ["stop", "word"] as const),
      glue: code ? "\n" : " ",
      strokes: timed(random, keys.slice(0, end), 1),
    });
  }
  return some;
}

it("types the shared examples in the same way", async () => {
  const lines = cases().map(({ name, text, manner, glue, strokes }) => {
    const { marks, slipped, reached } = replay(text, manner, strokes, glue);
    return JSON.stringify({
      name,
      text,
      manner,
      glue,
      strokes: strokes.map(({ key, at, hold }) => [key, at, hold]),
      marks: marks.join(""),
      slipped: slipped.flatMap((wrong, cell) => (wrong ? [cell] : [])),
      reached,
      score: scoreOf(text, manner, strokes, glue),
    });
  });
  expect(lines.length).toBeGreaterThan(145);
  await expect(`[\n${lines.join(",\n")}\n]\n`).toMatchFileSnapshot(
    "../../../shared/vectors/typing.json",
  );
});

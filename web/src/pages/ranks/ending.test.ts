import { expect, test } from "vitest";
import { examOn } from "../../game/fixtures";
import { nameOf, rankOf } from "../../game/ranks";
import { m } from "../../paraglide/messages";
import type { Judgement } from "../../state/tests.svelte";
import { endingOf, type Result } from "./ending";

/** The end of the last of these tests, or of one more that has come to nothing. */
function endOf(
  speeds: readonly number[],
  more: Partial<Result> = {},
  judged?: Judgement,
  passage = false,
) {
  const exams = speeds.map((speed, index) => examOn(`2027-01-${10 + index}`, speed, { passage }));
  const upTo = (count: number) => rankOf(exams.slice(0, count), "it", "it", "2027-02-01");
  const last = exams.at(-1)!;
  const result: Result = {
    before: upTo(judged ? exams.length : exams.length - 1),
    after: upTo(exams.length),
    valid: exams,
    score: { version: 1, typed: 400, right: 392, kept: 398, time: 120_000 },
    judgement: judged ?? { ...last, id: last.id, counts: true },
    until: 0,
    ...more,
  };
  return endingOf(result, "words");
}

test("three tests give the rank of the middle one", () => {
  const end = endOf([29, 33, 31]);
  expect(end.title).toBe(`${nameOf({ rank: 2, division: 1 })}!`);
  expect(end.lead).toMatch(/29.*31.*33/);
  expect(end).toMatchObject({ won: true, arrived: true, again: false });
});

test("a slower test takes nothing away, and is no victory", () => {
  const end = endOf([31, 31, 31, 28]);
  expect(end).toMatchObject({ won: false, arrived: false, again: false });
  expect(end.lead).toContain(nameOf({ rank: 2, division: 2 }));
});

test("a test that does not count says why, the first reason first", () => {
  const few = { version: 1 as const, typed: 150, right: 90, kept: 140, time: 120_000 };
  const wrong = { version: 1 as const, typed: 400, right: 364, kept: 398, time: 120_000 };
  const three = [31, 31, 31];
  expect(endOf(three, { score: few }, "away").title).toBe(m.ranks_short());
  // Nobody has to wait for the server to know this.
  expect(endOf(three, { score: wrong }, "away").title).toBe(m.ranks_imprecise({ accuracy: 91 }));
  expect(endOf(three, {}, "late").title).toBe(m.ranks_expired());
  expect(endOf(three, {}, "refused").title).toBe(m.ranks_refused());
  expect(endOf(three, {}, "away")).toMatchObject({ title: m.ranks_kept(), again: false });
  expect(endOf(three, {}, "late").again).toBe(true);
});

/** At Andante 3: Moderato 1 opens at 39, with two of three texts. */
const passing = (...speeds: readonly number[]) =>
  endOf([36, 36, 36, ...speeds], {}, undefined, true).lead;

test("before a rank opens the page says what the texts that are left have to do", () => {
  const rank = nameOf({ rank: 3, division: 0 });
  const speed = m.ranks_speed({ unit: "words", speed: 39 });
  const says = (missing: number, left: number) => m.ranks_passing({ rank, missing, left, speed });
  expect(passing(41)).toBe(says(1, 2));
  expect(passing(30)).toBe(says(2, 2));
  expect(passing(41, 30)).toBe(m.ranks_passing_last({ rank, speed }));
  expect(passing(41, 41)).toBe(says(0, 1));
  expect(passing(30, 30)).toBe(m.ranks_passing_over({ rank, needed: 2, speed }));
});

test("whoever goes up reads the speed that did it", () => {
  expect(endOf([31, 31, 31, 36, 37]).lead).toContain(m.ranks_speed({ unit: "words", speed: 37 }));
});

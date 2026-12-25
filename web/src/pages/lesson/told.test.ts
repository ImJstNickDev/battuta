import { beforeAll, describe, expect, it } from "vitest";
import { runOf } from "../../game/fixtures";
import { m } from "../../paraglide/messages";
import { overwriteGetLocale } from "../../paraglide/runtime";
import { leadOf, marksFor } from "./told";

beforeAll(() => overwriteGetLocale(() => "en"));

const run = runOf({
  day: "2027-01-18",
  place: "stop:it.fj.1",
  typed: 368,
  right: 329,
  time: 60_000,
});
const detailsOf = (game: "text" | "echo", outcome: object) =>
  marksFor({ game }, { run, usual: 100, measured: true, ...outcome }, "words").map(({ detail }) =>
    detail.replaceAll("\u00A0", " "),
  );

it("says what each star needs", () => {
  expect(detailsOf("text", {})[1]).toBe("329 letters right out of 368, 350 needed");
  const score = { ...run.score, words: { taken: 5, all: 11 } };
  expect(detailsOf("echo", { run: { ...run, score } })[2]).toBe(
    "5 words remembered out of 11, 9 needed",
  );
});

it("shows no second limit after a lost challenge", () => {
  expect(detailsOf("text", { passed: false })[1]).toBe("329 letters right out of 368");
});

/** What one star says for so many words, or letters, in a game. */
const said = (kind: "rain" | "echo" | "beat", won: number, locale: "it" | "en") =>
  m.lesson_mark_words_more({ kind, won, all: 40 }, { locale }).replaceAll("\u00a0", " ");

describe("the numbers of a game", () => {
  it("know one from many", () => {
    expect(said("rain", 1, "it")).toBe("1 parola presa su 40");
    expect(said("echo", 0, "it")).toBe("0 parole ricordate su 40");
    expect(said("beat", 1, "it")).toBe("1 lettera a tempo su 40");
    expect(said("beat", 39, "it")).toBe("39 lettere a tempo su 40");
    expect(said("rain", 1, "en")).toBe("1 word caught out of 40");
    expect(said("beat", 1, "en")).toBe("1 letter on the beat out of 40");
  });
});

it("says how many words the new keys have opened", () => {
  const task = { first: false, place: "stop:it.ty.challenge", needed: 90, game: "text" } as const;
  const streak = { days: 1, longest: 1, today: true, pauses: 0, week: [] };
  const outcome = { run, passed: true, over: false, streak };
  const reach = { before: 28, now: 61, all: 1000 };
  expect(leadOf(task, outcome, undefined, { left: 0 }, reach)).toMatch(
    /^You can type 61 of the 1.?000 most used words\. Before it was 28\.$/u,
  );
});

it("says one word a minute, and one letter right", () => {
  const slow = { ...run, score: { ...run.score, kept: 5 } };
  expect(detailsOf("text", { run: slow, first: true })[2]).toMatch(/^1 word a minute/u);
  const one = { ...run, score: { ...run.score, typed: 1, right: 1 } };
  expect(detailsOf("text", { run: one })[1]).toBe("1 letter right out of 1");
  expect(m.me_right({ right: 1 }, { locale: "it" })).toMatch(/^1.lettera giusta su 100$/u);
});

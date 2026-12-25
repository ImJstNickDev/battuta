import { expect, test } from "vitest";
import { ERASE, type Manner } from "../../model";
import { run, typed } from "./fixtures";
import { examplesOf } from "./slips";

const told = (text: string, manner: Manner, keys: string) =>
  examplesOf(run({ lines: [text], manner }), typed(keys, {}, 400)).map(
    (one) => `${one.kind}: ${one.typed}/${one.wanted}`,
  );

test("shows the word as it came out, only once for each mistake", () => {
  expect(told("il tavolo c’è", "stop", "il tabbvolo c’è")).toEqual(["key: tabolo/tavolo"]);
  expect(told("il tavolo c’è", "word", `il tab${ERASE}volo c’è`)).toEqual(["key: tabolo/tavolo"]);
});

test("a letter skipped, one too many and two swapped are different things", () => {
  expect(told("la montagna alta", "flow", "la motagna alta")).toEqual([
    "skipped: motagna/montagna",
  ]);
  expect(told("la montagna alta", "flow", "la mpontagna alta")).toEqual([
    "added: mpontagna/montagna",
  ]);
  expect(told("la montagna alta", "flow", "la mnotagna alta")).toEqual([
    "swapped: mnotagna/montagna",
  ]);
});

test("a space in the wrong place is not shown inside a word", () => {
  expect(told("la casa", "stop", "la ca sa")).toEqual([]);
});

test("marks around the word are left out, unless they are the mistake", () => {
  expect(told('la "casa." alta', "flow", 'la "cxasa." alta')).toEqual(["added: cxasa/casa"]);
  expect(told("la casa. alta", "flow", "la casak. alta")).toEqual(["added: casak/casa"]);
  expect(told("la casa. alta", "stop", "la casa,. alta")).toEqual(["key: casa,/casa."]);
});

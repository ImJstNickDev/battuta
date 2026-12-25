// @vitest-environment client
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ExamRecord } from "../api/generated/ExamRecord";
import { examOn, runOf, typedOn } from "../game/fixtures";
import type { Run } from "../model";

const MINUTE = 60_000;
/** The computer is an hour ahead of the server: no time of the server means anything here. */
const HERE = Date.UTC(2027, 0, 10, 13);

const run: Run = { ...runOf(typedOn("2027-01-10", "exam:one")), keys: "AA==" };
const record: ExamRecord = { ...examOn("2027-01-10", 40), id: "one", counts: true };
const sync = vi.fn(async () => undefined);
vi.mock("./app.svelte", () => ({
  app: { settings: { language: "it", layout: "us" }, rank: {}, runs: [], sync },
}));

/** What the server answers to a test: a record, or the code of an error. */
let answer: ExamRecord | string;
let handed = 0;

beforeEach(() => {
  vi.resetModules();
  handed = 0;
  vi.useFakeTimers({ now: HERE });
  vi.stubGlobal("fetch", async (path: string) => {
    if (path === "/api/exams")
      return Response.json({ id: "one", lines: ["a"], seconds: 120, valid: 10 * MINUTE });
    handed++;
    if (typeof answer !== "string") return Response.json(answer);
    if (answer === "offline") throw new TypeError("no network");
    return Response.json({ error: answer }, { status: 400 });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function over() {
  const { tests } = await import("./tests.svelte");
  const paper = await tests.ask();
  await vi.advanceTimersByTimeAsync(3 * MINUTE);
  tests.keep(paper);
  return { tests, first: await tests.handIn(run) };
}

test("a test waits for the network as long as its text is good, whatever the clock says", async () => {
  answer = "offline";
  const { tests, first } = await over();
  expect(first).toBe("away");
  expect(tests.waiting?.until).toBe(HERE + 10 * MINUTE);

  answer = record;
  await tests.handIn(run);
  expect(tests.judged).toEqual({ id: "one", judgement: record });
  expect(tests.waiting).toBeUndefined();
});

test("a test that nobody could hand in is late, and nobody tries again", async () => {
  answer = "offline";
  const { tests } = await over();
  vi.setSystemTime(HERE + 10 * MINUTE);
  expect(await tests.handIn(run)).toBe("late");
  const before = handed;
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(handed).toBe(before);
});

test("a text closed before its time was closed by another one", async () => {
  answer = "expired";
  expect((await over()).first).toBe("closed");
  answer = "inconsistent";
  expect((await over()).first).toBe("refused");
});

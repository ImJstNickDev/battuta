import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { dayOf } from "../../game/calendar";
import { loadCourse, loadLayout } from "../../learn/content";
import { DEFAULTS, type Run } from "../../model";
import { app } from "../../state/app.svelte";
import { taskAt } from "./task";

vi.mock("../../state/numbers", () => ({ slowNow: async () => ["th", "ou", "ve", "ly", "br"] }));

const NOW = Date.now();
const run: Run = {
  id: "a",
  at: NOW,
  day: dayOf(NOW),
  place: "stop:en.slow-pairs.1",
  language: "en",
  layout: "us",
  lines: ["the cat"],
  glue: " ",
  manner: "flow",
  score: { version: 1, typed: 7, right: 7, kept: 7, time: 1000 },
  grain: 1,
};

beforeEach(async () => {
  app.settings = { ...DEFAULTS, language: "en", layout: "us" };
  app.layout = await loadLayout("us");
  app.course = await loadCourse("en");
  app.today = dayOf(NOW);
  app.runs = [run];
  const data = { language: "en", unit: "en.slow-pairs" };
  app.events = [{ id: "s", at: NOW, day: run.day, kind: "start", data }];
});

it("names the slowest pairs in the unit about them, and in no other", async () => {
  expect((await taskAt("stop:en.slow-pairs.1"))?.intro).toMatch(/th, ou, ve, (and )?ly\.$/u);
  expect((await taskAt("stop:en.common-100.1"))?.intro).not.toMatch(/th, ou/u);
});

it("says where the fingers go before the first text, also after the lines of the first visit", async () => {
  const stop = "stop:en.fj.1";
  app.events = [];
  for (const before of [[], ["start:en"], ["start:en", "start:en.covered"]]) {
    app.runs = before.map((place) => ({ ...run, place }));
    expect(await taskAt(stop), before.join()).toMatchObject({
      first: true,
      intro: expect.stringMatching(/^Put your index fingers on F and J/u),
    });
  }
  app.runs = [{ ...run, place: stop }];
  expect((await taskAt(stop))?.first).toBe(false);
});

it("lets the rain fall for as long as its stop says", async () => {
  expect(await taskAt("stop:en.slow-pairs.2")).toMatchObject({ game: "rain", seconds: 120 });
  expect(await taskAt("game:rain")).toMatchObject({ game: "rain", seconds: 90 });
});

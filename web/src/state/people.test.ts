import { expect, it } from "vitest";
import { scoreOf } from "../engine/replay";
import { dayOf } from "../game/calendar";
import { streakOf } from "../game/streak";
import { loadCourse, loadLayout } from "../learn/content";
import { courseFor } from "../learn/keyboard";
import { pathOf } from "../learn/path";
import { PEOPLE, storeOf } from "./people";

const NOW = new Date(2026, 11, 25, 12).getTime();
const TODAY = dayOf(NOW);

async function person(name: string, language = "it", layout = "it-linux") {
  const wanted = PEOPLE[name];
  if (!wanted) throw new Error(name);
  const store = await storeOf(wanted, language, layout, NOW);
  const { runs, events } = await store.read();
  const course = courseFor(await loadCourse(language), await loadLayout(layout));
  const path = pathOf(course, runs, events);
  return { store, runs, path, streak: streakOf(runs, events, TODAY) };
}

it("has somebody whose streak can still be saved, and only with the long exercise", async () => {
  const { streak } = await person("saving");
  expect(streak).toMatchObject({ days: 0, pauses: 0, repair: { day: "2026-12-24" } });
});

it("has somebody on the twentieth day, in every language, with a pause spent this week", async () => {
  const { store, runs, path, streak } = await person("twentieth", "en", "us");
  expect(path.unit.number).toBeGreaterThan(8);
  expect(streak.week.map(({ state }) => state)).toContain("paused");
  expect(streak.today).toBe(false);
  const last = runs.at(-1);
  if (!last) throw new Error("nothing typed");
  const { lines, glue, manner, score } = last;
  expect(scoreOf(lines.join(glue), manner, await store.strokes(last.id), glue)).toEqual(score);
});

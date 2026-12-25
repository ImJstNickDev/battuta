import { expect, test, vi } from "vitest";
import { loadCourse } from "../learn/content";
import { DEFAULTS } from "../model";

const { app } = vi.hoisted(() => ({ app: {} as Record<string, unknown> }));
vi.mock("../state/app.svelte", () => ({ app }));
vi.mock("./worker", () => ({ canServe: false }));
vi.mock("./reminder", () => ({}));
const { unitsAhead } = await import("./quiet");

const course = await loadCourse("it");
const [, second] = course.units;
const python = course.branches.find(({ id }) => id.endsWith("python"));

const idsAhead = async (state: object): Promise<string[]> => {
  Object.assign(app, { runs: [], events: [], settings: DEFAULTS }, state);
  return (await unitsAhead(course)).map(({ id }) => id);
};

test("the units to come are those of the path, from the one of now", async () => {
  const ids = course.units.slice(1, 6).map(({ id }) => id);
  expect(await idsAhead({ path: { finished: false, unit: second } })).toEqual(ids);
});

test("after the path they are those of the branch that is open, or none", async () => {
  const path = { finished: true, unit: course.units.at(-1) };
  const settings = { ...DEFAULTS, branch: { it: python?.id } };
  const ids = python?.units.slice(0, 5).map(({ id }) => id);
  expect(ids).toHaveLength(5);
  expect(await idsAhead({ path, settings })).toEqual(ids);
  expect(await idsAhead({ path })).toEqual([]);
});

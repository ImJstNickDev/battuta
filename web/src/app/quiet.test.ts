import { expect, test, vi } from "vitest";
import { loadCourse } from "../learn/content";
import type { Stop, Unit } from "../learn/types";
import { DEFAULTS } from "../model";

const { app } = vi.hoisted(() => ({ app: {} as Record<string, unknown> }));
vi.mock("../state/app.svelte", () => ({ app }));
const done = () => Promise.resolve();
vi.mock("./worker", () => ({ canServe: true, serve: done, settle: done }));
vi.mock("./reminder", () => ({}));
vi.mock("./idle", () => ({ idle: done }));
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

/** Another browser, where the network goes away as soon as what is ahead of a person is there. */
async function away(state: { path: object; settings?: object }) {
  vi.resetModules();
  const { parts }: { parts: Record<string, () => Promise<{ default: any }>> } =
    await import("virtual:content");
  const here = new Set<string>();
  let online = true;
  for (const [name, load] of Object.entries(parts))
    parts[name] = async () => {
      if (!online && !here.has(name)) throw new Error(`${name} is not here`);
      here.add(name);
      return load();
    };
  const { loadLayout } = await import("../learn/content");
  const { textFor } = await import("../learn/texts");
  const { settleDown } = await import("./quiet");
  const layout = await loadLayout("it-windows");
  Object.assign(app, { runs: [], events: [], settings: DEFAULTS, layout }, state);
  await settleDown();
  online = false;
  return (unit: Unit, stop: Stop, due: readonly string[] = []) =>
    textFor({ course, unit, stop, layout, usual: 150, seed: 0, slow: [], hidden: new Set(), due });
}

test.each(["it.fj", "it.common-100", "it.quotes", "it.d47"])(
  "the texts of five units from %s are here without a network, whatever comes back",
  async (id) => {
    const at = course.units.findIndex((unit) => unit.id === id);
    const write = await away({ path: { course, finished: false, unit: course.units[at] } });
    for (const unit of course.units.slice(at, at + 5))
      for (const stop of unit.stops)
        expect((await write(unit, stop, [...unit.known])).lines.length).toBeGreaterThan(1);
  },
);

test("after the path the games and the exercises on slow words are here too", async () => {
  const [unit] = course.units.slice(-1);
  if (!unit) throw new Error("no units");
  const settings = { ...DEFAULTS, branch: { it: python?.id } };
  const write = await away({ path: { course, finished: true, unit }, settings });
  const rain = await write(unit, { id: "game:rain", kind: "rain", minutes: 1 });
  expect(rain.lines.length).toBeGreaterThan(1);
  const slow = { ...unit, source: "given:perché", keys: [] };
  const words = await write(slow, { id: "words:it.perché", kind: "sentences", minutes: 1 });
  expect(words.lines.length).toBeGreaterThan(1);
});

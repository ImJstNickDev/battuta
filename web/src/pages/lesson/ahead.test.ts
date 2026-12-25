import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULTS } from "../../model";

const { app, taskAt } = vi.hoisted(() => ({
  app: {} as Record<string, unknown>,
  taskAt: vi.fn(),
}));
vi.mock("../../state/app.svelte", () => ({ app }));
vi.mock("../../look/keyboard.svelte", () => ({ keyboard: { here: true } }));
vi.mock("./Typing.svelte", () => ({ default: "a page" }));
vi.mock("./task", () => ({ taskAt }));
const { readyAt } = await import("./ahead");

beforeEach(() => {
  Object.assign(app, { runs: [], events: [], settings: DEFAULTS, today: "2026-03-01" });
  taskAt.mockReset().mockImplementation(async (place: string) => ({ game: "text", place }));
});

it("makes a text once, for the path and for the page that shows it", async () => {
  const made = await readyAt("stop:it.fj.1");
  expect(await readyAt("stop:it.fj.1")).toBe(made);
  expect(taskAt).toHaveBeenCalledOnce();
});

it("makes it again when there is a run more, another setting, or another place", async () => {
  await readyAt("stop:it.fj.2");
  app["runs"] = [{}];
  await readyAt("stop:it.fj.2");
  app["settings"] = { ...DEFAULTS, layout: "us" };
  await readyAt("stop:it.fj.2");
  await readyAt("stop:it.fj.3");
  expect(taskAt).toHaveBeenCalledTimes(4);
});

it("asks again for what could not be downloaded", async () => {
  taskAt.mockRejectedValueOnce(new Error("offline"));
  await expect(readyAt("stop:it.fj.4")).rejects.toThrow("offline");
  expect(await readyAt("stop:it.fj.4")).toBeDefined();
});

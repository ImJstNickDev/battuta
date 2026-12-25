// @vitest-environment client
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { m } from "../paraglide/messages";

let show: typeof import("./network.svelte").show;
let theNews: typeof import("./network.svelte").theNews;
let watch: typeof import("./network.svelte").watch;

beforeEach(async () => {
  vi.useFakeTimers();
  // What was told before is forgotten.
  vi.resetModules();
  ({ show, theNews, watch } = await import("./network.svelte"));
});
afterEach(() => void vi.useRealTimers());

test("the news is told once, to somebody who has had the time to read it", () => {
  const path = show();
  watch(false, 0);
  expect(theNews()).toBe(m.app_offline());
  vi.advanceTimersByTime(500);
  path();
  const shop = show();
  expect(theNews()).toBe(m.app_offline());
  vi.advanceTimersByTime(5000);
  shop();
  expect(theNews()).toBe("");
  watch(false, 1);
  expect(theNews()).toBe("");

  // The server answers, but it does not have everything yet.
  watch(true, 1);
  expect(theNews()).toBe("");
  watch(true, 0);
  expect(theNews()).toBe(m.app_back());
});

test("a network that comes back with nothing to send takes its news away", () => {
  watch(false, 0);
  watch(true, 0);
  expect(theNews()).toBe("");
});

test("a network that comes and goes is told once, and then only when it stays away", () => {
  const said: string[] = [];
  for (let turn = 0; turn < 3; turn++) {
    watch(false, 1);
    said.push(theNews());
    vi.advanceTimersByTime(10_000);
    watch(true, 0);
    said.push(theNews());
    vi.advanceTimersByTime(10_000);
  }
  expect(said).toEqual([m.app_offline(), m.app_back(), "", "", "", ""]);
  watch(false, 0);
  vi.advanceTimersByTime(60_000);
  expect(theNews()).toBe(m.app_offline());
});

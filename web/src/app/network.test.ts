// @vitest-environment client
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { m } from "../paraglide/messages";
import { show, theNews, watch } from "./network.svelte";

beforeEach(() => void vi.useFakeTimers());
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

import { afterEach, expect, test, vi } from "vitest";
import { momentsFrom } from "./reminder";

vi.mock("./worker", () => ({ canServe: true }));
afterEach(() => vi.unstubAllEnvs());

const hourIn = (zone: string, at: number) =>
  new Intl.DateTimeFormat("sv", { timeZone: zone, dateStyle: "short", timeStyle: "short" }).format(
    at,
  );

test("the clock of the person stays the same when summer time begins", () => {
  vi.stubEnv("TZ", "Europe/Rome");
  const moments = momentsFrom(new Date("2027-03-26T12:00:00Z"), "19:30");
  expect(moments).toHaveLength(30);
  expect(moments.slice(0, 4).map(({ at }) => hourIn("Europe/Rome", at))).toEqual([
    "2027-03-26 19:30",
    "2027-03-27 19:30",
    "2027-03-28 19:30",
    "2027-03-29 19:30",
  ]);
  expect(moments[29]?.day).toBe("2027-04-24");
});

test("an hour that is over begins tomorrow, on the day of the person", () => {
  vi.stubEnv("TZ", "Pacific/Auckland");
  // The last evening of the year there, and still the morning in Greenwich.
  const [first] = momentsFrom(new Date("2026-12-31T08:00:00Z"), "20:00");
  expect(first?.day).toBe("2027-01-01");
  expect(hourIn("Pacific/Auckland", first?.at ?? 0)).toBe("2027-01-01 20:00");
});

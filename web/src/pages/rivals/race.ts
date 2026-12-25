/** A live race as this browser knows it: every message of the server changes it a little. */
import type { RaceState } from "../../api/generated/RaceState";
import type { RaceTell } from "../../api/generated/RaceTell";
import type { Runner } from "../../api/generated/Runner";

export interface Race {
  readonly me: number;
  readonly host: number;
  readonly state: RaceState;
  readonly language: string;
  readonly lines: readonly string[];
  readonly runners: readonly Runner[];
  /** When the race starts, on the clock of this page. */
  readonly start: number;
}

/** `now` is on the clock of the page. A message before the first `room` says nothing. */
export function told(race: Race | undefined, tell: RaceTell, now: number): Race | undefined {
  if (tell.type === "room") {
    const { me, host, state, language, lines, runners } = tell;
    // The text comes a moment before the count: the start of the race before says nothing.
    const news = state === "counting" && race?.state !== "counting";
    const start = news ? Number.POSITIVE_INFINITY : (race?.start ?? now);
    return { me, host, state, language, lines, runners, start };
  }
  if (!race) return undefined;
  switch (tell.type) {
    case "over":
      return { ...race, state: "over", runners: tell.runners };
    case "count":
      return { ...race, state: "counting", start: now + tell.wait };
    case "move":
      return {
        ...race,
        state: "running",
        runners: race.runners.map((one) => (one.id === tell.id ? { ...one, at: tell.at } : one)),
      };
    default:
      return {
        ...race,
        runners: race.runners.map((one) => (one.id === tell.runner.id ? tell.runner : one)),
      };
  }
}

/** The server tells where a runner is only to the others. */
export const reached = (runner: Runner, at: number): Runner =>
  runner.at < at ? { ...runner, at } : runner;

/** The first one first: who has a place, then who went further. */
export const ranked = (runners: readonly Runner[]): Runner[] =>
  runners.toSorted((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.at - a.at);

/** The place that somebody has now, while everybody runs. */
export const placeNow = (runners: readonly Runner[], id: number): number =>
  ranked(runners).findIndex((one) => one.id === id) + 1;

/** The one next to somebody on the text, among those who are still typing. */
export function nearest(runners: readonly Runner[], id: number): Runner | undefined {
  const mine = runners.find((one) => one.id === id);
  if (!mine) return undefined;
  const far = ({ at }: Runner) => Math.abs(at - mine.at);
  return runners
    .filter((one) => one !== mine && one.here && !one.place)
    .toSorted((a, b) => far(a) - far(b))[0];
}

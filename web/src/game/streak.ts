/** Days in a row, the pauses that save them, and the long exercise that repairs one. */
import params from "../../../shared/params.json";
import type { Event, Run } from "../model";
import { addDays, mondayOf } from "./calendar";
import { hardWonBy } from "./hard";
import type { DayState, Streak } from "./types";

const MOST = params.streak.pauses;

/** The missed day that a long exercise saves: only the one before it. */
export function repairedBy({ place, day }: Pick<Run, "place" | "day">): string | undefined {
  const before = addDays(day, -1);
  return place === `repair:${before}` ? before : undefined;
}

interface Walk {
  days: number;
  longest: number;
  pauses: number;
  /** Points spent for the pauses that were taken. */
  paid: number;
  /** The last missed day that nothing saved, and the days in a row that ended there. */
  lost?: { readonly day: string; readonly days: number };
  readonly states: ReadonlyMap<string, DayState>;
}

/**
 * Goes through the days in order, up to `today`. Only the day of a fact matters, never the order
 * in which the facts have arrived.
 */
function walk(runs: readonly Run[], events: readonly Event[], today: string): Walk {
  const typed = new Set<string>();
  const repaired = new Set<string>();
  const wins = new Map<string, string>();
  const bought = new Map<string, number[]>();
  for (const run of runs) {
    // A clock that ran ahead, or somebody who flew west: that day will come.
    if (run.day > today) continue;
    typed.add(run.day);
    if (run.place.startsWith("repair:")) repaired.add(repairedBy(run) ?? "");
    const subject = hardWonBy(run);
    if (subject && run.day < (wins.get(subject) ?? "9")) wins.set(subject, run.day);
  }
  for (const event of events) {
    if (event.kind !== "buy" || event.data.item !== "pause" || event.day > today) continue;
    bought.set(event.day, [...(bought.get(event.day) ?? []), event.data.price]);
  }
  const won = Map.groupBy(wins.values(), (of) => of);

  const states = new Map<string, DayState>();
  const now: Walk = { days: 0, longest: 0, pauses: 0, paid: 0, states };
  const stateOf = (day: string): DayState => {
    if (typed.has(day)) {
      now.days += 1;
      now.longest = Math.max(now.longest, now.days);
      return "done";
    }
    if (day === today) return "today";
    if (now.days === 0) return "missed";
    if (repaired.has(day)) return "repaired";
    if (now.pauses > 0) {
      now.pauses -= 1;
      return "paused";
    }
    now.lost = { day, days: now.days };
    now.days = 0;
    return "missed";
  };
  const pass = (day: string) => {
    now.pauses = Math.min(MOST, now.pauses + (won.get(day)?.length ?? 0));
    // Two devices can buy too many while they are apart: what does not fit is not paid.
    for (const price of (bought.get(day) ?? []).toSorted((a, b) => a - b)) {
      if (now.pauses === MOST) break;
      now.pauses += 1;
      now.paid += price;
    }
    states.set(day, stateOf(day));
  };
  // From one fact to the next while there is no streak, else day by day: a single run from a clock
  // that says 1970 would cost twenty thousand empty days.
  let day = "";
  for (const fact of [...new Set([...typed, ...bought.keys(), today])].toSorted()) {
    if (fact < day) continue;
    day = fact;
    do {
      pass(day);
      day = addDays(day, 1);
    } while (now.days > 0 && day <= today);
  }
  return now;
}

export function streakOf(runs: readonly Run[], events: readonly Event[], today: string): Streak {
  const { days, longest, pauses, lost, states } = walk(runs, events, today);
  const monday = mondayOf(today);
  return {
    days,
    longest,
    today: states.get(today) === "done",
    pauses,
    week: [0, 1, 2, 3, 4, 5, 6].map((after) => {
      const day = addDays(monday, after);
      return { day, state: day > today ? "later" : (states.get(day) ?? "missed") };
    }),
    ...(lost?.day === addDays(today, -1) && { repair: lost }),
  };
}

/** Yesterday was saved by a pause. On Mondays the week does not show it any more. */
export function pausedYesterday(runs: readonly Run[], streak: Streak, today: string): boolean {
  const yesterday = addDays(today, -1);
  const before = streak.days - Number(streak.today);
  return before > 0 && !runs.some((run) => run.day === yesterday || repairedBy(run) === yesterday);
}

/** Points spent for pauses. One that arrived when there were already three was not taken. */
export function pausesPaid(runs: readonly Run[], events: readonly Event[]): number {
  const days = events.flatMap((event) =>
    event.kind === "buy" && event.data.item === "pause" ? [event.day] : [],
  );
  return days.length > 0 ? walk(runs, events, days.toSorted().at(-1) ?? "").paid : 0;
}

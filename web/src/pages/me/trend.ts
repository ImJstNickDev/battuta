/** Whether somebody is getting faster, in one sentence that the numbers support. */
import { daysBetween } from "../../game/calendar";
import { m } from "../../paraglide/messages";
import type { Speeds } from "./facts";
import { count, inUnit } from "./say";

export function trendIn(
  { usual, needed: runs, whole, progress }: Omit<Speeds, "kinds">,
  today: string,
): string {
  if (!usual) return m.me_speed_early({ count: runs });
  if (!whole) return m.me_trend_learning();
  const { state, before, now, needed } = progress;
  if (state === "measuring")
    // Not how many days: code and new keys do not count, and what is old stops counting.
    return needed.days > 0
      ? m.me_trend_early()
      : m.me_trend_early_letters({ count: needed.letters, letters: count(needed.letters) });
  // How much is missing is a guess that changes with every day: only that it is missing is sure.
  if (state === "same" || !before || !now)
    return needed.letters > 0 ? m.me_trend_unsure() : m.me_trend_same();
  const weeksTo = (day: string) => Math.max(1, Math.round(daysBetween(before.day, day) / 7));
  // The title is about the latest runs, this about weeks: seldom, they do not say the same.
  const away = inUnit(usual.speed) - inUnit(before.usual);
  if (state === "faster" ? away > 0 : away < 0)
    return m.me_trend_before({ count: weeksTo(today), before: inUnit(before.usual) });
  return m.me_trend_average({
    count: weeksTo(now.day),
    before: inUnit(before.speed),
    now: inUnit(now.speed),
  });
}

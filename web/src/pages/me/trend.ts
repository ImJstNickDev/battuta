/** Whether somebody is getting faster, in one sentence that the numbers support. */
import { daysBetween } from "../../game/calendar";
import { m } from "../../paraglide/messages";
import type { Speeds } from "./facts";
import { count, inUnit } from "./say";

export function trendIn({ usual, needed: runs, whole, progress }: Omit<Speeds, "kinds">): string {
  if (!usual) return m.me_speed_early({ count: runs });
  if (!whole) return m.me_trend_learning();
  const { state, before, now, needed } = progress;
  if (state === "measuring")
    return needed.days > 0
      ? m.me_trend_early({ count: needed.days })
      : m.me_trend_early_letters({ count: count(needed.letters) });
  if (state === "same" || !before || !now) return m.me_trend_same();
  const change = {
    count: Math.max(1, Math.round(daysBetween(before.from, now.from) / 7)),
    before: inUnit(before.speed),
    now: inUnit(now.speed),
  };
  // The title is about the latest runs, this about weeks: seldom, they do not say the same.
  const away = inUnit(usual.speed) - change.before;
  if (state === "faster") return (away > 0 ? m.me_trend_faster : m.me_trend_faster_but)(change);
  return (away < 0 ? m.me_trend_slower : m.me_trend_slower_but)(change);
}

/** What the shop says about a thing, in sentences and in two words. */
import params from "../../../../shared/params.json" with { type: "json" };
import { inFigures } from "../../app/numbers";
import { seasonOf } from "../../game/calendar";
import type { Item, Slot } from "../../game/types";
import type { Run, Settings } from "../../model";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import { hands } from "../path/hands.svelte";
import type { Good, Person } from "./goods";
import { paceTo } from "./pace";

interface Typist extends Person {
  readonly runs: readonly Run[];
  readonly settings: Settings;
}

type Way = NonNullable<Item["won"]>;

const rankName = (rank: number) => params.ranks[rank]?.name ?? "";

const date = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(getLocale(), { ...options, timeZone: "UTC" }).format(new Date(day));

/** The name of a month, from 1. */
const monthName = (month: number) =>
  date(`2026-${String(month).padStart(2, "0")}-01`, { month: "long" });

/** The last day on which it is sold, for the things of a season. */
const lastDay = (today: string) => date(seasonOf(today).to, { day: "numeric", month: "short" });

/** Whole sentences, for each way to win something: `wins` before, `won` after. */
const HOW = {
  hint: (won: Way) =>
    won.by === "streak"
      ? m.shop_by_streak({ days: won.days })
      : won.by === "level"
        ? m.shop_by_level({ level: won.level })
        : m.shop_by_rank({ rank: rankName(won.rank) }),
  won: (won: Way) =>
    won.by === "streak"
      ? m.shop_won_streak({ days: won.days })
      : won.by === "level"
        ? m.shop_won_level({ level: won.level })
        : m.shop_won_rank({ rank: rankName(won.rank) }),
  win: (won: Way, { streak, level }: Person) =>
    won.by === "streak"
      ? m.shop_win_streak({ days: won.days, longest: streak.longest })
      : won.by === "level"
        ? m.shop_win_level({ level: won.level, now: level.number })
        : m.shop_win_rank({ rank: rankName(won.rank) }),
};

const PACES = {
  stops: m.shop_pace_stops,
  days: m.shop_pace_days,
  weeks: m.shop_pace_weeks,
  months: m.shop_pace_months,
};

function missing(price: number, { wallet, runs, today }: Typist): string {
  const count = price - wallet.balance;
  const pace = paceTo(count, runs, today);
  const points = m.shop_missing({ count, points: inFigures(count) });
  return `${points}${pace ? `, ${PACES[pace.unit]({ count: pace.count })}` : ""}.`;
}

/** Two words for the step on which it stands. */
export function hintOf({ state, item }: Good, { today }: Person): string {
  if (state === "worn") return m.shop_on();
  if (state === "yours") return item?.slot === "pause" ? m.shop_kept() : m.shop_yours();
  if (state === "after") return m.shop_after();
  if (item?.won) return HOW.hint(item.won);
  const quarter = item?.quarter;
  if (quarter && state === "season") return m.shop_from({ month: monthName(3 * quarter - 2) });
  const price = inFigures(item?.price ?? 0);
  return quarter ? `${price} ${m.shop_until({ day: lastDay(today) })}` : price;
}

/** `bought`: a moment ago. */
export function factsOf(
  slot: Slot,
  { state, item }: Good,
  person: Typist,
  bought: boolean,
): string[] {
  const { wallet, settings, today } = person;
  if (state === "worn") return [m.shop_is_on(), hands.typing ? m.shop_try() : m.shop_try_touch()];
  if (state === "yours") {
    const { balance } = wallet;
    const facts = [
      bought
        ? m.shop_bought({ count: balance, points: inFigures(balance) })
        : item?.won
          ? HOW.won(item.won)
          : m.shop_is_yours(),
    ];
    if (slot === "voice" && !settings.sounds.keys) facts.push(m.shop_keys());
    return facts;
  }
  if (state === "after") return [m.shop_pause_full()];
  if (item?.won) return [HOW.win(item.won, person)];
  const { price = 0, quarter } = item ?? {};
  if (quarter && state === "season")
    return [m.shop_season({ from: monthName(3 * quarter - 2), to: monthName(3 * quarter) })];
  const points = { count: price, points: inFigures(price) };
  const cost = quarter
    ? m.shop_price_until({ ...points, day: lastDay(today) })
    : m.shop_price(points);
  if (state === "far") return [cost, wallet.earned === 0 ? m.shop_earn() : missing(price, person)];
  // Said once, to who is about to spend for the first time.
  return wallet.spent === 0 ? [cost, m.shop_level()] : [cost];
}

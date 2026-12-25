/** What stands in the shop, and what each thing is for the person who looks at it. */
import params from "../../../../shared/params.json" with { type: "json" };
import { ITEMS, obstacleTo } from "../../game/shop";
import type { Item, Level, Slot, Streak, Wallet } from "../../game/types";
import type { Looks } from "../../look/worn.svelte";
import { m } from "../../paraglide/messages";
import { nameOf } from "./names";

/** What can be put on: everything but the pauses. */
export type Kind = keyof Looks;

export const KINDS: readonly Slot[] = [
  "ball",
  "metronome",
  "colours",
  "trail",
  "party",
  "voice",
  "typeface",
  "title",
  "plate",
  "pause",
];

export type GoodState =
  | "worn"
  /** Bought or won, and not worn. For a pause: put aside. */
  | "yours"
  | "open"
  /** There are not enough points. */
  | "far"
  /** It can only be won. */
  | "prize"
  /** It comes back with its season. */
  | "season"
  /** One pause at a time. */
  | "after";

export interface Good {
  /** Of the shop, or what the settings say when nothing is worn. */
  readonly id: string;
  readonly name: string;
  readonly state: GoodState;
  /** Nothing for what everybody has. */
  readonly item?: Item;
}

/** What the shop has to know about somebody. */
export interface Person {
  readonly settings: Looks;
  readonly wallet: Wallet;
  readonly streak: Streak;
  readonly level: Level;
  readonly today: string;
}

const STATES = {
  owned: "yours",
  prize: "prize",
  season: "season",
  full: "after",
  points: "far",
} as const;

function stateOf(item: Item, person: Person): GoodState {
  if (item.slot !== "pause" && person.settings[item.slot] === item.id) return "worn";
  const obstacle = obstacleTo(item, person.wallet, person.streak, person.today);
  return obstacle ? STATES[obstacle] : "open";
}

/** First the cheap ones. What no points can buy today stands at the top. */
const heightOf = ({ state, item }: Good) =>
  state === "season" ? Infinity : (item?.price ?? Number.MAX_SAFE_INTEGER);

export function goodsOf(slot: Slot, person: Person): readonly Good[] {
  const items = ITEMS.filter((item) => item.slot === slot);
  if (slot === "pause") {
    const { pauses } = person.streak;
    const [item] = items;
    if (!item) return [];
    return [m.shop_pause_first, m.shop_pause_second, m.shop_pause_third]
      .slice(0, params.streak.pauses)
      .map((name, index) => ({
        id: `pause.${index}`,
        name: name(),
        item,
        state: index < pauses ? "yours" : index === pauses ? stateOf(item, person) : "after",
      }));
  }
  const goods = items.map((item) => ({
    id: item.id,
    name: nameOf(item.id),
    state: stateOf(item, person),
    item,
  }));
  const id = slot === "title" ? "" : "plain";
  return [
    {
      id,
      name: slot === "title" ? m.shop_no_title() : nameOf("plain"),
      state: person.settings[slot] === id ? "worn" : "yours",
    },
    ...goods.toSorted((a, b) => heightOf(a) - heightOf(b) || 0),
  ];
}

/** How much of the way to a thing is behind, or nothing when it is not a matter of how much. */
export function shareOf({ state, item }: Good, person: Person): number | undefined {
  if (state === "far") return person.wallet.balance / (item?.price ?? Infinity);
  if (state !== "prize" || !item?.won || item.won.by === "rank") return undefined;
  const { won } = item;
  return won.by === "streak" ? person.streak.longest / won.days : person.level.number / won.level;
}

/** What was won and the shop has not shown yet. */
export const newsOf = (owned: ReadonlySet<string>, shown: readonly string[]): readonly Item[] =>
  ITEMS.filter(({ id, won }) => won && owned.has(id) && !shown.includes(id));

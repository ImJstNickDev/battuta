import { m } from "../paraglide/messages";

/** The words that stand beside a name, by their id in the shop. */
const TITLES: Readonly<Record<string, () => string>> = {
  "title.head": m.shop_item_title_head,
  "title.fingers": m.shop_item_title_fingers,
  "title.owl": m.shop_item_title_owl,
  "title.touch": m.shop_item_title_touch,
  "title.pinkie": m.shop_item_title_pinkie,
  "title.semicolon": m.shop_item_title_semicolon,
  "title.whirlwind": m.shop_item_title_whirlwind,
  "title.month": m.shop_item_title_month,
  "title.year": m.shop_item_title_year,
  "title.wind": m.shop_item_title_wind,
};

/** Nothing for who wears none. */
export const titleOf = (id: string): string => TITLES[id]?.() ?? "";

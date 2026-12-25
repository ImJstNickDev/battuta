import { afterEach, beforeEach, describe, expect, test } from "vitest";
import english from "../../messages/en/shop.json";
import italian from "../../messages/it/shop.json";
import { addDays, dayOf } from "./calendar";
import {
  boughtOn,
  chance,
  eventOf,
  examOn,
  runOf,
  shuffled,
  type Typed,
  typedOn,
} from "./fixtures";
import { hardOfSection, hardOfWeek, isWeekly } from "./hard";
import { earnedOf, levelOf, walletOf } from "./points";
import { nameOf, rankOf, ranksOf, STANDINGS } from "./ranks";
import { ITEMS, obstacleTo, winsOf } from "./shop";
import { pausedYesterday, streakOf } from "./streak";

const TODAY = "2027-01-20";
const NONE = new Set<string>();

/** What somebody with nothing but points can buy. */
const onSale = (today: string) =>
  ITEMS.filter(
    (item) =>
      !obstacleTo(
        item,
        { earned: 0, spent: 0, balance: Infinity, owned: NONE },
        streakOf([], [], today),
        today,
      ),
  );

const seasonal = (today: string) =>
  onSale(today)
    .filter(({ quarter }) => quarter)
    .map(({ id }) => id);

/** Runs of `days` days until today, with some missed ones, hard challenges and repairs. */
function history(count: number, days: number, seed: number): Typed[] {
  const next = chance(seed);
  return Array.from({ length: count }, () => {
    const day = addDays(TODAY, -Math.floor(next() * days));
    const kind = next();
    let place = "stop:it.fj.1";
    if (kind < 0.02) place = `hard:it.${Math.floor(next() * 20)}`;
    else if (kind < 0.05) place = `repair:${addDays(day, -1)}`;
    const typed = 1 + Math.floor(next() * 900);
    const right = Math.floor(typed * (0.8 + 0.2 * next()));
    return { day, place, typed, right, time: Math.floor(next() * 20 * 60_000) };
  });
}

describe("the day", () => {
  const zone = process.env["TZ"];
  beforeEach(() => {
    process.env["TZ"] = "Pacific/Auckland";
  });
  afterEach(() => {
    if (zone === undefined) delete process.env["TZ"];
    else process.env["TZ"] = zone;
  });

  test("is the one of the clock on the wall", () => {
    expect(dayOf(Date.UTC(2026, 11, 31, 10, 59))).toBe("2026-12-31");
    expect(dayOf(Date.UTC(2026, 11, 31, 11, 0))).toBe("2027-01-01");
  });
});

test("the order in which the facts arrive changes nothing", () => {
  const events = ["2026-12-20", "2027-01-02", "2027-01-03", "2027-01-03", "2027-01-10"].map((day) =>
    boughtOn(day),
  );
  const next = chance(7);
  for (const seed of [1, 2, 3, 4, 5]) {
    const runs = history(60, 50, seed);
    const facts = (list: Typed[], bought = events) => [
      streakOf(list.map(runOf), bought.map(eventOf), TODAY),
      walletOf(list.map(runOf), bought.map(eventOf), NONE),
    ];
    expect(facts(shuffled(runs, next), shuffled(events, next))).toEqual(facts(runs));
  }
});

test("no run takes points away, whenever it arrives", () => {
  for (const seed of [1, 2, 3]) {
    const runs = history(120, 4, seed).map(runOf);
    let before = 0;
    for (let count = 1; count <= runs.length; count++) {
      const earned = earnedOf(runs.slice(0, count));
      expect(earned).toBeGreaterThanOrEqual(before);
      before = earned;
    }
  }
});

describe("the wallet", () => {
  const rich = [{ ...typedOn("2027-01-01"), typed: 5000, right: 5000 }].map(runOf);

  test("something bought on two devices at once is paid once", () => {
    const events = [
      boughtOn("2027-01-02", "ball.lemon", 300),
      boughtOn("2027-01-03", "ball.lemon", 250),
      boughtOn("2027-01-03", "plate.dots", 800),
    ].map(eventOf);
    expect(walletOf(rich, events, new Set(["trail.comet"]))).toEqual({
      earned: 5000,
      spent: 1050,
      balance: 3950,
      owned: new Set(["trail.comet", "ball.lemon", "plate.dots"]),
    });
  });

  test("only the pauses that were taken are paid", () => {
    const events = Array.from({ length: 4 }, () => eventOf(boughtOn("2027-01-02")));
    expect(walletOf(rich, events, NONE)).toMatchObject({ spent: 4500, balance: 500, owned: NONE });
  });

  test("two devices that spent the same points leave a balance of zero, not less", () => {
    const events = [
      boughtOn("2027-01-02", "plate.scales", 4000),
      boughtOn("2027-01-02", "ball.record", 5000),
    ];
    expect(walletOf(rich, events.map(eventOf), NONE).balance).toBe(0);
  });
});

const paused = (days: string[], today: string) => {
  const runs = days.map((day) => runOf(typedOn(day)));
  const events = [eventOf(boughtOn("2027-01-02"))];
  return pausedYesterday(runs, streakOf(runs, events, today), today);
};

test("a pause that saved yesterday is known on Monday too", () => {
  const days = ["2027-01-01", "2027-01-02"];
  expect(paused(days, "2027-01-04")).toBe(true);
  expect(paused([...days, "2027-01-04"], "2027-01-04")).toBe(true);
  expect(paused([...days, "2027-01-03"], "2027-01-04")).toBe(false);
  // Two days without typing, one pause: the days begin again.
  expect(paused([...days, "2027-01-05"], "2027-01-05")).toBe(false);
  expect(paused(["2027-01-04"], "2027-01-04")).toBe(false);
});

test("hard challenges", () => {
  const runs = [
    typedOn("2027-01-18", "hard:en.2027-W03", 95),
    typedOn("2027-01-18", "hard:it.home", 94),
    typedOn("2027-01-18", "hard:it.top", 100),
  ].map(runOf);
  expect(hardOfWeek(runs, "it", TODAY)).toEqual({
    place: "hard:it.2027-W03",
    week: "2027-W03",
    until: "2027-01-24",
    won: true,
  });
  expect(hardOfWeek(runs, "it", "2027-01-25").won).toBe(false);
  expect(["hard:it.2027-W03", "hard:it.home", "test:25w"].map(isWeekly)).toEqual([
    true,
    false,
    false,
  ]);
  expect(hardOfSection(runs, "it.home")).toEqual({ place: "hard:it.home", won: false });
  expect(hardOfSection(runs, "it.top").won).toBe(true);
});

test("ranks count up, and their names stay on one line", () => {
  expect(STANDINGS).toHaveLength(22);
  expect(
    [0, 1, 2, 3, 21].map((index) => nameOf(STANDINGS[index] ?? { rank: 0, division: 0 })),
  ).toEqual(["Largo\u00A01", "Largo\u00A02", "Largo\u00A03", "Adagio\u00A01", "Prestissimo"]);
});

describe("the shop", () => {
  test("has enough of everything", () => {
    expect(new Set(ITEMS.map(({ id }) => id)).size).toBe(ITEMS.length);
    const slots = Map.groupBy(ITEMS, ({ slot }) => slot);
    expect(slots.get("pause")?.map(({ price }) => price)).toEqual([1500]);
    slots.delete("pause");
    expect(slots.size).toBe(9);
    for (const [slot, items] of slots) {
      expect(items.length, slot).toBeGreaterThanOrEqual(6);
      expect(items.length, slot).toBeLessThanOrEqual(14);
      expect(Math.min(...items.map(({ price = Infinity }) => price)), slot).toBeLessThanOrEqual(
        1500,
      );
    }
  });

  test("everything is either sold or won, with ranks that exist", () => {
    for (const { id, price, won, quarter } of ITEMS) {
      expect((price === undefined) !== (won === undefined), id).toBe(true);
      if (won?.by === "rank") expect(won.rank, id).toBeGreaterThan(0);
      if (quarter !== undefined) expect([1, 2, 3, 4], id).toContain(quarter);
    }
  });

  test("every thing has a name of its own in both languages", () => {
    for (const messages of [italian, english]) {
      const names = new Map(Object.entries(messages));
      const found = ITEMS.map(({ id }) => names.get(`shop_item_${id.replace(".", "_")}`));
      expect(found).not.toContain(undefined);
      expect(new Set(found).size).toBe(ITEMS.length);
    }
  });

  test("the first thing comes within two days, then there is always one within a week", () => {
    const prices = ITEMS.map(({ price = 0 }) => price).filter(Boolean);
    expect([Math.min(...prices), Math.max(...prices)]).toEqual([300, 50_000]);
    // From 600 points a day to 2,500 in half a year, always for the cheapest thing on sale.
    const owned = new Set(["pause"]);
    let [balance, last] = [0, 0];
    for (let day = 1; day <= 180; day++) {
      balance += 600 + (1900 * day) / 180;
      const left = onSale(addDays("2027-01-15", day)).filter(({ id }) => !owned.has(id));
      for (const { id, price = 0 } of left.toSorted((x, y) => (x.price ?? 0) - (y.price ?? 0))) {
        if (price > balance) break;
        balance -= price;
        owned.add(id);
        last = day;
      }
      expect(day - last, `day ${day}`).toBeLessThanOrEqual(day < 3 ? 1 : 7);
    }
  });

  test("somebody eager, with 160,000 points after two months, has bought less than half of it", () => {
    const all = ITEMS.reduce((sum, { price = 0 }) => sum + price, 0);
    expect(all).toBeGreaterThan(2 * 160_000);
  });

  test("the looks of a season come back every year", () => {
    expect(seasonal("2027-03-31")).toEqual([
      "ball.wool",
      "colours.frost",
      "trail.snow",
      "party.snowman",
    ]);
    expect(seasonal("2028-01-01")).toEqual(seasonal("2027-03-31"));
    expect(seasonal("2027-04-01")).toContain("ball.ladybird");
    expect(onSale(TODAY).map(({ id }) => id)).not.toContain("ball.moon");
  });

  test("says why something cannot be bought", () => {
    const runs = [{ ...typedOn(TODAY), typed: 5000, right: 5000 }].map(runOf);
    const why = (id: string, events = [boughtOn(TODAY, "ball.lemon", 300)]) => {
      const facts = events.map(eventOf);
      const item = ITEMS.find((one) => one.id === id);
      if (!item) throw new Error(`There is no ${id}`);
      return obstacleTo(
        item,
        walletOf(runs, facts, new Set(["voice.bells"])),
        streakOf(runs, facts, TODAY),
        TODAY,
      );
    };
    expect(why("ball.lemon")).toBe("owned");
    expect(why("voice.bells")).toBe("owned");
    expect(why("ball.sun")).toBe("prize");
    expect(why("ball.melon")).toBe("season");
    expect(why("plate.carpet")).toBe("points");
    expect(why("ball.button")).toBeUndefined();
    expect(why("pause")).toBeUndefined();
    expect(why("pause", [boughtOn(TODAY), boughtOn(TODAY), boughtOn(TODAY)])).toBe("full");
  });

  test("prizes come from the best rank ever, the longest streak and the level", () => {
    const old = ["2026-10-01", "2026-10-02", "2026-10-03"].map((day) =>
      examOn(day, 40, { layout: "us" }),
    );
    const streak = streakOf(
      Array.from({ length: 7 }, (_, index) => runOf(typedOn(addDays("2026-11-01", index)))),
      [],
      TODAY,
    );
    expect(streak.days).toBe(0);
    const ranks = ranksOf([...old, examOn(TODAY, 30)], TODAY);
    expect(ranks).toHaveLength(2);
    expect(winsOf(levelOf(44_100), streak, ranks)).toEqual(
      new Set(["metronome.baton", "voice.organ", "trail.footprints", "party.fireworks"]),
    );
    expect(winsOf(levelOf(0), streakOf([], [], TODAY), [])).toEqual(NONE);
  });
});

test("ten thousand runs are a matter of milliseconds, even with one from 1970", () => {
  const runs = [...history(10_000, 730, 1), typedOn("1970-01-01")].map(runOf);
  const events = Array.from({ length: 50 }, (_, index) =>
    eventOf(boughtOn(addDays(TODAY, -9 * index))),
  );
  const exams = Array.from({ length: 200 }, (_, index) => examOn(addDays(TODAY, -index), 40));
  // It takes 7 ms, and 30 when the computer has far too much to do. The limit is above that too:
  // what has to be caught is work that grows with the square of the runs.
  const times = Array.from({ length: 30 }, () => {
    const start = performance.now();
    levelOf(walletOf(runs, events, NONE).earned);
    streakOf(runs, events, TODAY);
    hardOfWeek(runs, "it", TODAY);
    rankOf(exams, "it", "it", TODAY);
    return performance.now() - start;
  });
  expect(Math.min(...times)).toBeLessThan(100);
});

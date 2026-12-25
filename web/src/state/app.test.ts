// @vitest-environment client
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Info } from "../api/generated/Info";
import { dayOf } from "../game/calendar";
import { ITEMS } from "../game/shop";
import { loadCourse } from "../learn/content";
import { DEFAULTS, type Event, type Run, type Stroke } from "../model";
import { getLocale } from "../paraglide/runtime";
import { forget, openStore } from "../store/store";
import { Server, USER } from "../store/stories";
import { App, type Typed } from "./app.svelte";

vi.mock(import("../store/store"), { spy: true });

const DAY = 86_400_000;
const NOON = new Date(2026, 11, 25, 12).getTime();

/** The few things of a browser that the app looks at. */
let page = new EventTarget();
const reload = vi.fn();
let kept = new Map<string, string>();
let server = new Server();
let network = true;
let asked = 0;
/** The next answer about who is here waits for this. */
let slow: Promise<unknown> | undefined;
let me: Info["me"] = null;
/** Days that the clock of this computer is ahead. */
let ahead = 0;
const PERSON = { id: USER, name: "Marta", role: "user", passkeys: 0, duels: 0 } as const;

const info = (): Info => ({
  version: "1",
  setup: false,
  guests: true,
  boards: true,
  language: "it",
  password: 10,
  contact: "",
  hidden: {},
  me,
  now: Date.now() - 86_400_000 * ahead,
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOON, toFake: ["Date"] });
  server.now = NOON + 100 * DAY;
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  // The apps of the tests before this one still use theirs.
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("navigator", { languages: ["it-IT", "en"], platform: "Linux x86_64" });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  for (const name of ["addEventListener", "removeEventListener"] as const)
    vi.stubGlobal(name, page[name].bind(page));
  vi.stubGlobal("location", { search: "", reload });
  vi.stubGlobal("fetch", async (path: string, { body }: { body?: string }) => {
    if (!network) throw new TypeError("no network");
    if (path !== "/api/info" && !me)
      return Response.json({ error: "unauthorized" }, { status: 401 });
    if (path !== "/api/info") return Response.json(server.answer(JSON.parse(body ?? "")));
    asked++;
    const [wait, answer] = [slow, info()];
    slow = undefined;
    await wait;
    return Response.json(answer);
  });
});

afterEach(async () => {
  // Left open, the apps of this test would hear those of the next one, and ask for the same person.
  for (const { value } of vi.mocked(openStore).mock.results) (await value).close();
  vi.mocked(openStore).mockClear();
  kept = new Map();
  server = new Server();
  network = true;
  me = null;
  ahead = 0;
  asked = 0;
  slow = undefined;
  reload.mockClear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function open(): Promise<App> {
  const app = new App();
  await app.open();
  return app;
}

/** Somebody who types a text, with a wrong key before some of its letters. */
function typed(place: string, text: string, slips = 0, at = Date.now()): Typed {
  const strokes: Stroke[] = [];
  for (const [index, key] of Array.from(text).entries()) {
    if (index < slips) strokes.push({ key: "#", at: strokes.length * 200, hold: 80 });
    strokes.push({ key, at: strokes.length * 200, hold: 80 });
  }
  return {
    place,
    language: "it",
    layout: "it-linux",
    lines: [text],
    glue: " ",
    manner: "stop",
    strokes,
    at,
  };
}

const TEXT = "fj fj jf jf ff jj fj fj jf jf ff jj fj fj jf jf fj j";

/** What was typed on another day. */
const old = (id: string, days: number, more: Partial<Run> = {}): Run => {
  const at = NOON - days * DAY;
  const score = { version: 1, typed: 3000, right: 3000, kept: 3000, time: 600_000 } as const;
  return {
    id,
    at,
    day: dayOf(at),
    place: "stop:it.fj.1",
    language: "it",
    layout: "it-linux",
    lines: ["fj"],
    glue: " ",
    manner: "stop",
    score,
    grain: 1,
    ...more,
  };
};

/** Facts that are in this browser before the app opens. */
async function keep(user: number | "guest", ...facts: (Run | Event | [string, unknown])[]) {
  const store = await openStore(user);
  for (const fact of facts)
    if (Array.isArray(fact)) await store.set(...fact);
    else await ("score" in fact ? store.addRun(fact) : store.addEvent(fact));
  await store.sync();
  store.close();
}

const item = (id: string) => {
  const found = ITEMS.find((one) => one.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe("opening", () => {
  it("shows what is here without a network, for the person of the last time", async () => {
    me = PERSON;
    await open();
    network = false;
    await keep(USER, old("a", 1), old("b", 0), ["theme", "dark"]);
    const app = await open();
    expect(app.ready).toBe(true);
    expect(app.runs.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(app.settings.theme).toBe("dark");
    expect(app.streak).toMatchObject({ days: 2, today: true });
    await expect.poll(() => app.online).toBe(false);
    await expect.poll(() => app.waiting).toBe(3);
    expect(app.info?.me?.name).toBe("Marta");
  });

  it("guesses language and keyboard until somebody chooses them", async () => {
    const app = await open();
    expect(app.settings).toMatchObject({ language: "it", layout: "it-linux" });
    await expect.poll(() => app.path?.unit.id).toBe("it.fj");
    app.set("layout", "us");
    await expect.poll(() => app.layout?.id).toBe("us");
    app.set("language", "en");
    await expect.poll(() => app.path?.unit.id).toBe("en.fj");
    expect((await open()).settings).toMatchObject({ language: "en", layout: "us" });
  });

  it("does not break on what another version has written", async () => {
    const strange: [string, unknown][] = [
      ["language", "tlh"],
      ["layout", 7],
      ["path", "tunnel"],
      ["size", 90],
      ["sounds", null],
      ["ball", "trail.snow"],
      ["branch", { it: 3 }],
      ["future", { any: "thing" }],
      ["title", "title.owl"],
      ["constructor", 1],
      ["__proto__", 1],
    ];
    await keep("guest", ...strange);
    const app = await open();
    expect(app.settings).toEqual({
      ...DEFAULTS,
      language: "it",
      layout: "it-linux",
      title: "title.owl",
    });
    const store = await openStore("guest");
    expect((await store.read()).settings.get("path")).toBe("tunnel");
    store.close();
  });

  it("tries again to get a course that did not arrive", async () => {
    const app = new App();
    vi.spyOn(app, "courseIn").mockRejectedValueOnce(new Error("no network"));
    const told = vi.spyOn(console, "error").mockReturnValue();
    network = false;
    await app.open();
    await expect.poll(() => told).toHaveBeenCalledTimes(1);
    expect(app.course).toBeUndefined();
    page.dispatchEvent(new globalThis.Event("focus"));
    await expect.poll(() => app.path?.unit.id).toBe("it.fj");
    told.mockRestore();
  });

  it("speaks the language that the person has chosen, and tries only once", async () => {
    await keep("guest", ["locale", "en"]);
    expect(getLocale()).toBe("it");
    void new App().open();
    await expect.poll(() => reload).toHaveBeenCalledTimes(1);
    expect(getLocale()).toBe("en");
    expect((await open()).ready).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("people", () => {
  it("brings what a guest did to the account they open, and leaves it there", async () => {
    const app = await open();
    await app.finish(typed("stop:it.fj.1", TEXT));
    me = PERSON;
    await app.change(info());
    expect(app.runs).toHaveLength(1);
    await expect.poll(() => server.shelf.runs).toHaveLength(1);
    me = null;
    await app.change(info());
    expect(app.runs).toEqual([]);
    expect(app.info?.me).toBeNull();
  });

  it("gives nothing of a guest to somebody who says that it is not theirs", async () => {
    const app = await open();
    app.set("theme", "dark");
    await app.finish(typed("stop:it.fj.1", TEXT));
    me = PERSON;
    await app.change(info(), true);
    expect(app.runs).toEqual([]);
    expect(app.settings.theme).toBe(DEFAULTS.theme);
    me = null;
    await app.change(info());
    expect(app.runs).toEqual([]);
    expect(app.settings.theme).toBe(DEFAULTS.theme);
  });

  it("does not open the facts of whoever has signed out, without a network either", async () => {
    me = PERSON;
    const app = await open();
    await app.finish(typed("stop:it.fj.1", TEXT));
    network = false;
    await app.change({ ...info(), me: null });
    const next = await open();
    expect(next.info?.me).toBeNull();
    expect(next.runs).toEqual([]);
  });

  it("does not go on showing whoever has signed out in another tab", async () => {
    me = PERSON;
    const [app, other] = [await open(), await open()];
    await app.finish(typed("stop:it.fj.1", TEXT));
    await expect.poll(() => other.runs).toHaveLength(1);
    me = null;
    await app.change(info(), true);
    page.dispatchEvent(new Event("storage"));
    // The gate shows only the way in.
    await expect.poll(() => other.gone?.me).toBeNull();
  });

  it("keeps for its owner what is typed when the session has just been closed", async () => {
    me = PERSON;
    const app = await open();
    await app.finish(typed("stop:it.fj.1", TEXT));
    await app.sync();
    me = null;
    page.dispatchEvent(new globalThis.Event("online"));
    await expect.poll(() => app.gone?.me).toBeNull();
    await app.finish(typed("stop:it.fj.2", TEXT));
    expect(app.runs).toHaveLength(2);
    // Read again, the page knows nobody.
    expect((await open()).runs).toEqual([]);

    me = PERSON;
    await app.change(info());
    expect(app.gone).toBeUndefined();
    expect(app.runs).toHaveLength(2);
    await expect.poll(() => server.shelf.runs).toHaveLength(2);
    me = null;
    await app.change(info());
    expect(app.runs).toEqual([]);
  });

  it.each(["here", "in another tab"])(
    "shows only the way in until the facts of whoever signs in %s have come",
    async (where) => {
      me = PERSON;
      await keep(USER, old("a", 0));
      await forget(USER);
      me = { ...PERSON, id: USER + 1 };
      const app = await open();
      me = null;
      page.dispatchEvent(new globalThis.Event("online"));
      await expect.poll(() => app.gone?.me).toBeNull();

      const seen: unknown[] = [];
      const answer = server.answer.bind(server);
      vi.spyOn(server, "answer").mockImplementation((request) => {
        if (app.runs.length === 0) seen.push(app.gone?.me);
        return answer(request);
      });
      me = PERSON;
      if (where === "here") await app.change(info());
      else page.dispatchEvent(new globalThis.Event("online"));
      await expect.poll(() => app.runs).toHaveLength(1);
      expect(seen).toContain(null);
      expect(seen).not.toContain(undefined);
      expect(app.gone).toBeUndefined();
    },
  );

  it("does not believe an answer that is older than a sign in", async () => {
    await open();
    const { promise, resolve } = Promise.withResolvers<void>();
    slow = promise;
    // It asks who is here, and the answer is still on its way.
    const app = await open();
    me = PERSON;
    await app.change(info());
    resolve();
    await expect.poll(() => asked).toBe(3);
    await app.sync();
    expect(app.info?.me?.name).toBe("Marta");
    expect((await open()).info?.me?.name).toBe("Marta");
  });

  it("waits for the past of whoever signs in on a new browser", async () => {
    me = PERSON;
    await keep(USER, old("a", 0), ["theme", "dark"]);
    await forget(USER);
    me = null;
    const app = await open();
    me = PERSON;
    await app.change(info());
    expect(app.runs.map(({ id }) => id)).toEqual(["a"]);
    expect(app.settings.theme).toBe("dark");
  });

  it("counts a long past while it arrives, and shows nothing of it before the end", async () => {
    me = PERSON;
    await keep(USER, old("a", 2), old("b", 1), old("c", 0));
    await forget(USER);
    server.page = 1;
    const app = new App();
    const seen: (number | undefined)[] = [];
    const answer = server.answer.bind(server);
    vi.spyOn(server, "answer").mockImplementation((request) => {
      seen.push(app.arriving);
      expect(app.runs).toEqual([]);
      return answer(request);
    });
    await app.open();
    expect(seen[0]).toBeUndefined();
    expect(seen).toEqual(expect.arrayContaining([1, 2]));
    expect(app).toMatchObject({ arriving: undefined, whole: true });
    expect(app.runs).toHaveLength(3);
  });

  it("says that a part is missing, when the network goes away halfway", async () => {
    me = PERSON;
    await keep(USER, old("a", 1), old("b", 0));
    await forget(USER);
    server.page = 1;
    const answer = server.answer.bind(server);
    const once = vi.spyOn(server, "answer").mockImplementation((request) => {
      network = false;
      return answer(request);
    });
    const app = await open();
    expect(app).toMatchObject({ arriving: undefined, whole: false, online: false });
    expect(app.runs).toHaveLength(1);
    once.mockRestore();
    network = true;
    await app.sync();
    await expect.poll(() => app.whole).toBe(true);
    expect(app.runs).toHaveLength(2);
  });

  it("shows what another tab has added, and never loses what is being typed here", async () => {
    const [one, other] = [await open(), await open()];
    await Promise.all([
      one.finish(typed("stop:it.fj.1", TEXT)),
      other.finish(typed("stop:it.fj.2", TEXT)),
    ]);
    await expect.poll(() => one.runs).toHaveLength(2);
    await expect.poll(() => other.runs).toHaveLength(2);
  });
});

describe("the end of a text", () => {
  it("tells what the first run of all has changed", async () => {
    const app = await open();
    const { run, ...told } = await app.finish(typed("stop:it.fj.1", TEXT));
    expect(run).toMatchObject({ day: "2026-12-25", language: "it", layout: "it-linux" });
    expect(run.id).toMatch(/^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u);
    expect(Number.parseInt(run.id.replace("-", "").slice(0, 12), 16)).toBe(NOON);
    expect(told).toMatchObject({
      points: TEXT.length,
      before: { number: 0 },
      after: { number: 0 },
      firstToday: true,
      streak: { days: 1, today: true },
      usual: 40,
      marks: { end: true, precise: true, fast: true },
      pause: false,
      won: [],
    });
    expect(told).not.toHaveProperty("passed");
    expect(app.path?.at).toBe(1);
    expect(app.wallet.balance).toBe(TEXT.length);
    expect(app.runs[0]).not.toHaveProperty("keys");
    expect(await app.strokes(run.id)).toHaveLength(TEXT.length);
    expect(await app.withKeys(run)).toEqual(run);
    const again = await app.finish(typed("stop:it.fj.2", TEXT));
    expect(again.firstToday).toBe(false);
    // Three hundred letters a minute are the usual now.
    expect(again.usual).toBeGreaterThan(290);
  });

  it("leaves the news of the day to a page that tells it, not to the lines of the first visit", async () => {
    const app = await open();
    for (const place of ["start:it", "start:it.covered"]) await app.finish(typed(place, TEXT));
    const first = await app.finish(typed("stop:it.fj.1", TEXT));
    expect(first).toMatchObject({ firstToday: true, streak: { days: 1 } });
    expect((await app.finish(typed("stop:it.fj.2", TEXT))).firstToday).toBe(false);
  });

  it("opens the next unit when its challenge is won, and only then", async () => {
    const app = await open();
    const lost = await app.finish(typed("stop:it.fj.challenge", TEXT, 10));
    expect(lost).toMatchObject({ passed: false });
    expect(lost.opened).toBeUndefined();
    const won = await app.finish(typed("stop:it.fj.challenge", TEXT));
    expect(won).toMatchObject({ passed: true, opened: { id: "it.dk" } });
    const again = await app.finish(typed("stop:it.fj.challenge", TEXT));
    expect(again.passed).toBe(true);
    expect(again.opened).toBeUndefined();
  });

  it("opens no unit when the path is over, not even for who jumps to its end", async () => {
    const app = await open();
    const outcome = await app.finish(typed("skip:it.page", TEXT));
    expect(outcome).toMatchObject({ passed: true, over: true });
    expect(outcome.opened).toBeUndefined();
    expect((await app.finish(typed("skip:it.page", TEXT))).over).toBe(false);
  });

  it("asks less of a challenge at every try, as the path says", async () => {
    const app = await open();
    const passed: (boolean | undefined)[] = [];
    // About 87 letters right out of 100, where the first try wants 90.
    const slips = Math.round(TEXT.length * 0.13);
    while (passed.length < 3)
      passed.push((await app.finish(typed("stop:it.fj.challenge", TEXT, slips))).passed);
    expect(passed).toEqual([false, false, true]);
    expect(app.path?.unit.id).toBe("it.dk");
  });

  it("knows the path of a branch, and of a language that is not the chosen one", async () => {
    const app = await open();
    const { branches } = await loadCourse("en");
    const [first, second] = branches.find(({ units }) => units.length > 1)?.units ?? [];
    const challenge = typed(`stop:${first?.id}.challenge`, TEXT);
    const { opened } = await app.finish({ ...challenge, language: "en" });
    expect(opened?.id).toBe(second?.id);
  });

  it("gives the day to whoever began before midnight", async () => {
    await keep("guest", old("a", 1));
    const app = await open();
    const night = new Date(2026, 11, 26).getTime();
    vi.setSystemTime(night + 30_000);
    const late = await app.finish(typed("stop:it.fj.2", TEXT, 0, night - 30_000));
    expect(late).toMatchObject({ firstToday: true, streak: { days: 2, today: true } });
    expect(late.run.day).toBe("2026-12-25");
    expect(app.today).toBe("2026-12-26");
    expect(app.streak).toMatchObject({ days: 2, today: false });
    const next = await app.finish(typed("stop:it.fj.3", TEXT));
    expect(next).toMatchObject({ firstToday: true, streak: { days: 3 } });
  });

  it("tells a pause that was won from one that was spent", async () => {
    const { at, day } = old("a", 2);
    const pause: Event = { id: "p", at, day, kind: "buy", data: { item: "pause", price: 1500 } };
    await keep("guest", old("a", 2), pause);
    const app = await open();
    expect(app.streak).toMatchObject({ days: 1, pauses: 0, today: false });
    const { pause: won, streak } = await app.finish(typed("stop:it.fj.2", TEXT));
    expect(won).toBe(false);
    expect(streak).toMatchObject({ days: 2, pauses: 0 });
    const hard = await app.finish(typed("hard:it.2026-W52", TEXT));
    expect(hard).toMatchObject({ passed: true, pause: true, streak: { pauses: 1 } });
    const again = await app.finish(typed("hard:it.2026-W52", TEXT));
    expect(again).toMatchObject({ passed: true, pause: false });
  });

  it("keeps the keyboard that was typed on, when another tab has chosen a new one", async () => {
    const app = await open();
    app.set("layout", "us");
    const { run } = await app.finish(typed("stop:it.fj.1", TEXT));
    expect(run.layout).toBe("it-linux");
  });

  it("names what was won with it, once", async () => {
    const week = [6, 5, 4, 3, 2, 1].map((days) => old(`day ${days}`, days));
    await keep("guest", ...week);
    const app = await open();
    expect((await app.finish(typed("stop:it.fj.2", TEXT))).won).toEqual(["trail.footprints"]);
    expect((await app.finish(typed("stop:it.fj.2", TEXT))).won).toEqual([]);
  });
});

describe("the rest", () => {
  it("sells once, and only what can be paid", async () => {
    await keep("guest", old("a", 0));
    const app = await open();
    expect(await app.buy(item("ball.planet"))).toBe(false);
    const twice = await Promise.all([app.buy(item("pause")), app.buy(item("ball.button"))]);
    expect(twice).toEqual([true, true]);
    expect(app.wallet).toMatchObject({ earned: 3000, spent: 2200 });
    expect(await app.buy(item("ball.button"))).toBe(false);
    expect((await open()).wallet.balance).toBe(800);
  });

  it("begins the path where it is told", async () => {
    const app = await open();
    await expect.poll(() => app.path).toBeDefined();
    await app.startAt("it.sl");
    expect(app.path?.unit.id).toBe("it.sl");
  });

  it("erases everything, and nobody goes on wearing it", async () => {
    await keep("guest", old("a", 1), old("b", 0));
    const app = await open();
    await app.buy(item("ball.button"));
    app.set("ball", "ball.button");
    app.set("theme", "dark");
    vi.setSystemTime(NOON + 1000);
    await app.erase("everything", Date.now());
    expect(app.runs).toEqual([]);
    expect(app.wallet).toMatchObject({ earned: 0, balance: 0 });
    expect(app.settings).toMatchObject({ ball: "plain", theme: "dark" });
  });

  it("erases also what a clock that is ahead has written", async () => {
    await keep("guest", old("a", 0), old("b", -0.5));
    const app = await open();
    await app.erase("everything", Date.now());
    expect(app.runs).toEqual([]);
    const { run } = await app.finish(typed("stop:it.fj.1", TEXT));
    await expect.poll(() => app.runs[0]?.at).toBeGreaterThan(run.at);
    expect((await open()).runs).toHaveLength(1);
  });

  it("works out again only what has changed", async () => {
    await keep("guest", old("a", 0));
    const app = await open();
    await expect.poll(() => app.path).toBeDefined();
    const all = () => [app.path, app.wallet, app.level, app.streak, app.rank];
    const before = all();
    app.set("theme", "dark");
    for (const [index, one] of all().entries()) expect(one).toBe(before[index]);
  });

  it("knows that the clock of this computer is days away", async () => {
    const app = await open();
    expect(app.ahead).toBe(0);
    ahead = 5;
    page.dispatchEvent(new globalThis.Event("online"));
    await expect.poll(() => app.ahead).toBe(5);
    ahead = -3;
    page.dispatchEvent(new globalThis.Event("online"));
    await expect.poll(() => app.ahead).toBe(-3);
  });

  it("notices a new day when the computer wakes up, and asks for a new version", async () => {
    const app = await open();
    await expect.poll(() => asked).toBe(1);
    vi.setSystemTime(NOON + DAY);
    page.dispatchEvent(new globalThis.Event("visibilitychange"));
    expect(app.today).toBe("2026-12-26");
    await expect.poll(() => asked).toBe(2);
    // Behind other pages it can miss a challenge.
    page.dispatchEvent(new globalThis.Event("visibilitychange"));
    await expect.poll(() => asked).toBe(3);
  });
});

const own = (title: string) => ({ title, author: "", text: "# Uno\nPerché no?\nGià." });

/** Too random to be compressed. */
const chance = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(49_152))));

describe("texts of one's own", () => {
  it("reach another browser, with their names, until they are dropped", async () => {
    me = PERSON;
    const app = await open();
    const id = await app.addText({ ...own("Diario"), author: `${"a".repeat(130)} ` });
    expect(app.texts).toEqual([{ id, title: "Diario", author: "a".repeat(120) }]);
    // The pages keep all the events in memory: the text is not among them.
    expect(JSON.stringify(app.events)).not.toContain("body");
    await app.renameText({ id, title: "Lettere", author: "" });
    await app.sync();

    vi.stubGlobal("indexedDB", new IDBFactory());
    const other = await open();
    await other.sync();
    expect(other.texts).toEqual([{ id, title: "Lettere", author: "" }]);
    expect(await other.textOf(id)).toBe(own("").text);
    await other.dropText(id);
    expect(other.texts).toEqual([]);
    expect(await other.textOf(id)).toBeUndefined();
    await other.sync();
    await app.sync();
    expect(app.texts).toEqual([]);
  });

  it("have a limit", async () => {
    const app = await open();
    for (let number = 0; number < 20; number++) {
      vi.setSystemTime(NOON + number);
      await app.addText(own(`${number}`));
    }
    vi.setSystemTime(NOON + DAY);
    await expect(app.addText(own("One more"))).rejects.toMatchObject({ trouble: "full" });
    await app.dropText(app.texts[0]?.id ?? "");
    const large = Array.from({ length: 45 }, chance).join("\n");
    await expect(app.addText({ ...own("Too much"), text: large })).rejects.toMatchObject({
      trouble: "large",
    });
    await app.addText(own("One more"));
    expect(app.texts.map(({ title }) => title).slice(0, 2)).toEqual(["One more", "18"]);
  });
});

/**
 * What the pages read, and the few things that they can ask for.
 *
 * It holds the facts, and everything else is worked out from them by the pure parts, only when a
 * fact has changed and only if somebody reads it. Pages never talk to the store, and never keep a
 * copy of what is here.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { ApiError, getInfo, rememberInfo } from "../api/client";
import type { Info } from "../api/generated/Info";
import { clockGrain } from "../engine/clock";
import { deflated, pack } from "../engine/log";
import { scoreOf } from "../engine/replay";
import { dayOf } from "../game/calendar";
import { earnedOf, isFull, levelOf, walletOf } from "../game/points";
import { rankOf, ranksOf } from "../game/ranks";
import { unrested } from "../game/rest";
import { obstacleTo, winsOf } from "../game/shop";
import { streakOf } from "../game/streak";
import type { Item, Level, RankState, Streak, Wallet } from "../game/types";
import { keepIn, LANGUAGES, LAYOUTS, loadCourse, loadLayout } from "../learn/content";
import { courseFor } from "../learn/keyboard";
import { guessLayout } from "../learn/layouts";
import { isLook } from "../learn/look";
import {
  type Kept,
  LARGEST_TEXT,
  LONGEST_NAME,
  MOST_TEXTS,
  type OwnText,
  TextError,
  textsIn,
} from "../learn/own";
import { branchPathOf, findStop, type Marks, marksOf, pacesOf, pathOf } from "../learn/path";
import type { Course, Layout, PathState, Unit } from "../learn/types";
import {
  accuracyOf,
  DEFAULTS,
  type Event,
  type Exam,
  type Glue,
  type Manner,
  type Run,
  type Settings,
  type Stroke,
} from "../model";
import { extractLocaleFromNavigator, getLocale, isLocale, setLocale } from "../paraglide/runtime";
import {
  type Facts,
  forget,
  type Listener,
  openStore,
  rememberedInfo,
  type Status,
  type Store,
} from "../store/store";
import { newId } from "./id";
import { settingsIn } from "./settings";

/** What a page knows about a text that has just been typed. */
export interface Typed {
  readonly place: string;
  /** Both as they were at the beginning of the text: another tab can choose others meanwhile. */
  readonly language: string;
  readonly layout: string;
  readonly lines: readonly string[];
  readonly glue: Glue;
  readonly manner: Manner;
  readonly strokes: readonly Stroke[];
  /** Unix time of the first press. */
  readonly at: number;
  /** Only in the games. */
  readonly words?: { readonly taken: number; readonly all: number };
}

/** What a run has changed: everything that the end of a stop has to tell. */
export interface Outcome {
  /** With its key log: the runs of `app.runs` have none, see `app.withKeys`. */
  readonly run: Run;
  /** Points given by this run. In a very long day they can be fewer than its letters. */
  readonly points: number;
  readonly before: Level;
  readonly after: Level;
  /** On the day of the run: yesterday, for whoever began before midnight. */
  readonly streak: Streak;
  /** That day counts from now on, or since a line of the first visit, which has not said it. */
  readonly firstToday: boolean;
  /** Only for the stops of a path, their reviews and their challenges. */
  readonly marks?: Marks;
  /** Letters a minute, as a rule, before this run: a guess, if it is the first of its sort. */
  readonly usual: number;
  readonly measured: boolean;
  /** Only for what can be missed: a challenge, a hard one, an official test that the server still
   * has to confirm. */
  readonly passed?: boolean;
  /** The unit that a won challenge has opened. */
  readonly opened?: Unit;
  /** The challenge was the last one, of the path or of a branch. */
  readonly over: boolean;
  /** A pause for the streak was won. */
  readonly pause: boolean;
  /** Ids of the things that came with this run. */
  readonly won: readonly string[];
  /** That day has reached the minutes that give points. */
  readonly full: boolean;
  /** Minutes without a rest, when another half hour has just gone by, or 0. */
  readonly unrested: number;
}

/** Milliseconds that a page waits for the server, when only its answer can say what to show. */
const PATIENCE = 4000;

/** `work` gets a function to call when the server has answered: then it is worth waiting on. */
const soon = (work: (answered: () => void) => Promise<unknown>): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, PATIENCE);
    work(() => clearTimeout(timer)).then(resolve, reject);
  });

/** On the keyboards used so far. The same course each time: its word lists are kept with it. */
const courses = new Map<string, Promise<Course>>();

const isLanguage = (code: string | undefined) => LANGUAGES.some((one) => one.code === code);

/** What this browser seems to type, until somebody says it on the page `/start`. */
async function guess(): Promise<Partial<Settings>> {
  const spoken = [...navigator.languages.map((one) => one.split("-")[0]), getLocale()];
  const language = spoken.find(isLanguage);
  return { ...(language && { language }), layout: await guessLayout(LAYOUTS) };
}

/**
 * The interface in a language: Paraglide remembers it in this browser, and the texts change when
 * the page is read again. It never comes back when that has to happen.
 */
function speak(locale: string): Promise<void> {
  if (!isLocale(locale) || locale === getLocale()) return Promise.resolve();
  void setLocale(locale, { reload: false });
  // A browser that keeps nothing would read the page again for ever.
  if (getLocale() !== locale) return Promise.resolve();
  location.reload();
  return new Promise(() => {});
}

/** Names can be as long as a page: a file says what it wants. */
const short = (name: string): string => Array.from(name.trim()).slice(0, LONGEST_NAME).join("");

/** The things of the shop that a person wears, by the names of their settings. */
const LOOKS = [
  "ball",
  "metronome",
  "colours",
  "voice",
  "trail",
  "party",
  "typeface",
  "title",
  "plate",
] as const;

type Bare<One> = One extends Event ? Omit<One, "id" | "at" | "day"> : never;

export class App {
  /** The answer of the server, or the last one that this browser remembers. */
  info = $state.raw<Info>();
  /**
   * The server has signed out whoever is here: its answer. They stay until they sign in again or
   * play as a guest, so what they are typing goes to nobody else. The gate shows them only the way
   * in, until the facts of whoever takes it are here: nobody may see those of the one before.
   */
  gone = $state.raw<Info>();
  /** The server answered the last time that it was asked. */
  online = $state(true);
  /** Days that the clock of this computer is ahead of the one of the server. Behind is negative. */
  ahead = $state(0);
  /** Facts and settings have been read: pages can be shown. */
  ready = $state(false);
  /** Facts still to be sent. */
  waiting = $state(0);
  /** False when the browser keeps nothing: what is typed goes away with the page. */
  lasting = $state(true);
  /** False on a new device, until everything from the others is here. */
  whole = $state(true);
  /** Runs that have come so far, while the first answers bring a long past to a new device. */
  arriving = $state<number>();

  settings = $state.raw<Readonly<Settings>>(DEFAULTS);
  /** In the order of their time, without their key logs: `withKeys` has them. */
  runs = $state.raw<readonly Run[]>([]);
  events = $state.raw<readonly Event[]>([]);
  exams = $state.raw<readonly Exam[]>([]);
  /** The local day. It changes at midnight, and when the computer wakes up. */
  today = $state(dayOf(Date.now()));

  /** Those of the language and of the keyboard chosen, once they are here. */
  course = $state.raw<Course>();
  layout = $state.raw<Layout>();

  readonly #path = $derived(this.course && pathOf(this.course, this.runs, this.events));
  readonly #streak = $derived(streakOf(this.runs, this.events, this.today));
  readonly #level = $derived(levelOf(earnedOf(this.runs)));
  readonly #ranks = $derived(ranksOf(this.exams, this.today));
  readonly #wallet = $derived(
    walletOf(this.runs, this.events, winsOf(this.#level, this.#streak, this.#ranks)),
  );
  readonly #texts = $derived(textsIn(this.events));
  readonly #erased = $derived(
    this.events.reduce(
      (last, { kind, data }) => (kind === "erase" ? Math.max(last, data.before) : last),
      0,
    ),
  );
  readonly #language = $derived(this.settings.language);
  readonly #keyboard = $derived(this.settings.layout);
  readonly #rank = $derived(rankOf(this.exams, this.#language, this.#keyboard, this.today));

  #store: Store | undefined;
  #user: number | "guest" = "guest";
  #guess: Partial<Settings> = {};
  /** Goes up at every change made here: whatever was read before it is old. */
  #changes = 0;
  #reading: Promise<void> = Promise.resolve();
  /** Goes up when somebody signs in or out here. */
  #visits = 0;
  /** People come and go one at a time. */
  #coming: Promise<void> = Promise.resolve();
  #clock: ReturnType<typeof setTimeout> | undefined;

  /** Reads what this browser has, then asks the server. */
  async open(): Promise<void> {
    this.#guess = await guess();
    addEventListener("focus", () => this.#wake());
    document.addEventListener("visibilitychange", () =>
      this.#wake(document.visibilityState === "visible"),
    );
    this.#wake();

    if (import.meta.env.DEV) {
      const person = await (await import("./people")).personIn(location, this.#guess);
      if (person) {
        this.#take(person.store, person.info, await person.store.read());
        this.ready = true;
        return;
      }
    }

    addEventListener("online", () => void this.#ask());
    addEventListener("offline", () => (this.online = false));
    // Somebody has come or gone in another tab: this one must not go on showing who was here.
    addEventListener("storage", () => {
      if (this.gone || rememberedInfo()?.me?.id !== this.info?.me?.id) void this.#ask();
    });
    const last = rememberedInfo();
    if (last) {
      await this.#next(() => this.#enter(last));
      void this.#ask();
    } else {
      // The answer decides which page comes first.
      await soon(() => this.#ask());
      if (!this.#store) await this.#next(() => this.#enter(this.info));
      if (!this.settings.locale && !extractLocaleFromNavigator())
        await speak(this.info?.language ?? "");
    }
    this.ready = true;
  }

  /** Only this page has some of what was typed: closed, it takes that away. */
  get loose(): boolean {
    return !this.lasting && !this.online && this.waiting > 0;
  }

  get path(): PathState | undefined {
    return this.#path;
  }

  get wallet(): Wallet {
    return this.#wallet;
  }

  get level(): Level {
    return this.#level;
  }

  get streak(): Streak {
    return this.#streak;
  }

  /** For the language and the keyboard chosen. */
  get rank(): RankState {
    return this.#rank;
  }

  /** The key logs of the runs before this time are gone. */
  get erased(): number {
    return this.#erased;
  }

  /** The texts that the person brought, the latest first. */
  get texts(): readonly Kept[] {
    return this.#texts;
  }

  /** After another `locale` the page is read again: its texts are in the language that it had. */
  set<Key extends keyof Settings>(key: Key, value: Settings[Key]): void {
    this.settings = { ...this.settings, [key]: value };
    this.#changes++;
    const kept = this.#kept.set(key, value);
    if (key === "language" || key === "layout" || key === "fingers") void this.#prepare();
    if (key === "locale") void kept.then(() => speak(this.settings.locale));
  }

  /** Keeps a run, sends it, and says what it has changed. */
  async finish(typed: Typed): Promise<Outcome> {
    const { place, language, layout, lines, glue, manner, strokes, at, words } = typed;
    const [keys, course] = await Promise.all([
      pack(strokes),
      // Without its course the run counts all the same: only the path has nothing to say about it.
      this.courseIn(language).catch(() => undefined),
    ]);
    const run: Omit<Run, "keys"> = {
      id: newId(),
      at,
      day: dayOf(at),
      place,
      language,
      layout,
      lines: [...lines],
      glue,
      manner,
      score: { ...scoreOf(lines.join(glue), manner, strokes, glue), ...(words && { words }) },
      grain: clockGrain(strokes),
    };
    const stop = course && findStop(course, place);
    const branch = course?.branches.find(({ id }) => id === stop?.unit.group);
    const now = () => ({
      path:
        branch && course
          ? branchPathOf(course, branch, this.runs, this.events)
          : this.#pathOn(course),
      wallet: this.wallet,
      level: this.level,
      // Whoever began before midnight has saved that day, not this one.
      streak: run.day === this.today ? this.streak : streakOf(this.runs, this.events, run.day),
    });

    this.#wake();
    // From here to `after` nothing else can change the facts.
    const { runs } = this;
    const before = now();
    this.runs = runs.toSpliced(runs.findLastIndex((one) => one.at <= at) + 1, 0, run);
    const after = now();
    this.#changes++;
    const whole = { ...run, keys };
    await this.#kept.addRun(whole);

    const paces = pacesOf(runs, run.language);
    const usual = paces.at(place);
    const asked =
      stop && before.path?.stopsOf(stop.unit).find((one) => one.place === place)?.stop.needed;
    const passed = passedBy(run, asked ?? stop?.stop.needed);
    const over = !before.path?.finished && after.path?.finished === true;
    const ahead = passed && !over && after.path?.unit !== before.path?.unit;
    const opened = ahead ? after.path?.unit : undefined;
    return {
      run: whole,
      points: after.wallet.earned - before.wallet.earned,
      before: before.level,
      after: after.level,
      streak: after.streak,
      firstToday: !runs.some(({ day, place: other }) => day === run.day && !isLook(other)),
      ...(stop && { marks: marksOf(run, usual) }),
      usual,
      measured: paces.knows(place),
      over,
      ...(passed !== undefined && { passed }),
      ...(opened && { opened }),
      pause: after.streak.pauses > before.streak.pauses,
      won: [...after.wallet.owned].filter((id) => !before.wallet.owned.has(id)),
      full: isFull(this.runs, run.day) && !isFull(runs, run.day),
      unrested: unrested(runs, whole),
    };
  }

  /** The course of a language on the keyboard in use: `course`, when it is that one. */
  courseIn(language: string): Promise<Course> {
    const { layout, fingers } = this.settings;
    return keepIn(courses, `${language} ${layout} ${fingers.join()}`, async () => {
      const [course, keyboard] = await Promise.all([loadCourse(language), this.keyboard()]);
      return courseFor(course, keyboard);
    });
  }

  /** False when it cannot be bought: `obstacleTo` in `game/shop` says why. */
  async buy(item: Item): Promise<boolean> {
    const { id, price } = item;
    if (price === undefined || obstacleTo(item, this.wallet, this.streak, this.today)) return false;
    await this.#record({ kind: "buy", data: { item: id, price } });
    return true;
  }

  /** Puts the beginning of the path of the chosen language at a unit. */
  startAt(unit: string): Promise<void> {
    return this.#record({ kind: "start", data: { language: this.settings.language, unit } });
  }

  /** Keeps a text and gives its id. It fails with a `TextError` when there is no room for it. */
  async addText({ title, author, text }: OwnText): Promise<string> {
    if (this.texts.length >= MOST_TEXTS) throw new TextError("full");
    const body = await deflated(text);
    // Four characters of Base64 are three bytes.
    if ((body.length / 4) * 3 > LARGEST_TEXT) throw new TextError("large");
    const id = newId();
    const data = { id, title: short(title), author: short(author) };
    await this.#record({ kind: "text", data }, id, body);
    return id;
  }

  async renameText({ id, title, author }: Kept): Promise<void> {
    await this.#record({ kind: "text", data: { id, title: short(title), author: short(author) } });
  }

  /** From every device, and from the server. The runs typed on it stay, without its words. */
  dropText(id: string): Promise<void> {
    return this.#record({ kind: "drop", data: { id } });
  }

  /** The whole text, or nothing when it is gone. */
  textOf(id: string): Promise<string | undefined> {
    return this.#kept.text(id);
  }

  /** Erases the key logs of the runs before a time, or everything that there is now. */
  async erase(what: "keys" | "everything", before: number): Promise<void> {
    if (what === "keys") return this.#record({ kind: "erase", data: { before } });
    // Some facts may come from a clock that is ahead of this one.
    let end = before;
    for (const { at } of [...this.runs, ...this.events, ...this.exams]) end = Math.max(end, at + 1);
    await this.#record({ kind: "reset", data: { before: end } });
    await this.#read();
    // Nobody goes on wearing what they do not have any more.
    for (const key of LOOKS)
      if (this.settings[key] !== DEFAULTS[key] && !this.wallet.owned.has(this.settings[key]))
        this.set(key, DEFAULTS[key]);
  }

  /** Empty once they have been erased. They can be on the server only: then it takes a network. */
  strokes(run: string): Promise<readonly Stroke[]> {
    return this.#kept.strokes(run);
  }

  /** A run as it travels to the server, or nothing when its key log has been erased. */
  async withKeys(run: Run): Promise<Run | undefined> {
    const strokes = await this.strokes(run.id);
    return strokes.length > 0 ? { ...run, keys: await pack(strokes) } : undefined;
  }

  /** Sends and takes what is new, whatever the network does. What has arrived is here at its end. */
  async sync(): Promise<void> {
    await this.#kept.sync();
    await this.#reading;
  }

  /** Sends what it can, then says how many facts only this browser has. */
  async unsent(): Promise<number> {
    await this.sync();
    return this.#kept.unsent();
  }

  /**
   * After signing in or out: other facts, from the beginning. `info` is a new answer of the server.
   * `erased`: what this browser has of whoever goes away is gone too, a guest or a closed account.
   */
  async change(info: Info, erased = false): Promise<void> {
    this.#visits++;
    const { gone } = this;
    // Without a network, the next start must not find whoever has just gone away.
    rememberInfo(info);
    await this.#become(info, erased);
    // The store of whoever is back has stopped asking.
    if (gone) void this.#kept.sync();
  }

  #become(info: Info, erased = false): Promise<void> {
    return this.#next(async () => {
      // Before anybody else comes in: what a guest leaves goes to them.
      if (erased && (info.me?.id ?? "guest") !== this.#user) await forget(this.#user);
      await this.#enter(info);
    });
  }

  get #kept(): Store {
    if (!this.#store) throw new Error("nothing has been read yet");
    return this.#store;
  }

  #next(work: () => Promise<void>): Promise<void> {
    this.#coming = this.#coming.catch(() => undefined).then(work);
    return this.#coming;
  }

  async #enter(info: Info | undefined): Promise<void> {
    const user = info?.me?.id ?? "guest";
    if (this.#store && user === this.#user) {
      [this.info, this.gone] = [info, undefined];
      return;
    }
    let store: Store | undefined;
    let told: Status | undefined;
    let missed = false;
    let answered: (() => void) | undefined;
    const listen: Listener = (status, news) => {
      told = status;
      if (store && store === this.#store) return this.#hear(status, news);
      missed ||= news;
      if (!answered || status.confirmed === 0) return;
      answered();
      this.arriving = status.confirmed;
    };
    const opened = await openStore(user, listen);
    store = opened;
    let facts = await opened.read();
    if (!facts.whole) {
      // A new device: without this, whoever has come far would see the first step.
      await soon((heard) => {
        answered = heard;
        return opened.sync();
      });
      answered = undefined;
      missed = false;
      facts = await opened.read();
    }
    const before = this.#store;
    this.#user = user;
    this.#take(opened, info, facts);
    this.arriving = undefined;
    before?.close();
    if (told) this.#hear(told, missed);
    await speak(this.settings.locale);
  }

  #take(store: Store, info: Info | undefined, facts: Facts): void {
    this.#store = store;
    [this.info, this.gone] = [info, undefined];
    this.waiting = 0;
    this.#fill(facts);
  }

  #fill({ runs, events, exams, settings, whole }: Facts): void {
    this.whole = whole;
    this.runs = runs;
    this.events = events;
    this.exams = exams;
    this.settings = settingsIn(settings, this.#guess);
    void this.#prepare();
  }

  #hear({ online, signedOut, waiting, lasting }: Status, news: boolean): void {
    if (online !== undefined) this.online = online;
    this.waiting = waiting;
    this.lasting = lasting;
    // `gone`: they may have signed in again in another tab.
    if (signedOut || this.gone) void this.#ask();
    if (news) this.#reading = this.#read();
  }

  async #read(): Promise<void> {
    const store = this.#kept;
    let changes: number;
    let facts: Facts;
    do {
      changes = this.#changes;
      facts = await store.read();
      if (store !== this.#store) return;
    } while (changes !== this.#changes);
    this.#fill(facts);
  }

  async #ask(): Promise<void> {
    const visits = this.#visits;
    let info: Info;
    try {
      info = await getInfo();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.online = error.code !== "offline";
      return;
    }
    this.online = true;
    this.ahead = Math.round((Date.now() - info.now) / 86_400_000) || 0;
    // Somebody has come or gone in the meantime, and this answer may not know it.
    if (visits !== this.#visits) return this.#ask();
    if (!info.me && this.#user !== "guest") {
      this.gone = info;
      return;
    }
    await this.#become(info);
    // What could not be downloaded without a network.
    await this.#prepare();
  }

  /**
   * A computer that sleeps stops its timers too: none of them lasts longer than a minute. `back`:
   * the page was behind others, and somebody may have sent a challenge.
   */
  #wake(back = false): void {
    clearTimeout(this.#clock);
    const now = Date.now();
    const midnight = new Date(now).setHours(24, 0, 0, 0);
    this.#clock = setTimeout(() => this.#wake(), Math.min(midnight - now, 60_000));
    if (this.ready) void this.#prepare();
    const today = dayOf(now);
    if (today === this.today && !back) return;
    this.today = today;
    // Whoever never closes the page finds out about a new version of the app.
    if (this.ready) void this.#ask();
  }

  /** A keyboard under the fingers of this person: the one in use, as a rule. */
  keyboard(id = this.settings.layout): Promise<Layout> {
    return loadLayout(id, this.settings.fingers);
  }

  /** The course and the keyboard of the settings. The old ones stay until these are here. */
  async #prepare(): Promise<void> {
    const { language, layout, fingers } = this.settings;
    try {
      const [course, keyboard] = await Promise.all([this.courseIn(language), this.keyboard()]);
      const now = this.settings;
      if (
        language !== now.language ||
        layout !== now.layout ||
        fingers.join() !== now.fingers.join()
      )
        return;
      this.layout = keyboard;
      this.course = course;
    } catch (error) {
      // Without a network, or with a bad one: `#wake` tries again.
      console.error(error);
    }
  }

  #pathOn(course: Course | undefined): PathState | undefined {
    return course === this.course ? this.path : course && pathOf(course, this.runs, this.events);
  }

  /** `body`: that of a text, which only the store has. */
  async #record(fact: Bare<Event>, id = newId(), body?: string): Promise<void> {
    const at = Date.now();
    const event: Event = { id, at, day: dayOf(at), ...fact };
    this.events = [...this.events, event];
    this.#changes++;
    await this.#kept.addEvent(
      event.kind === "text" && body !== undefined
        ? { ...event, data: { ...event.data, body } }
        : event,
    );
  }
}

/** `needed` is what the stop asks for. The challenge of a week and an official test have none. */
function passedBy(run: Omit<Run, "keys">, needed?: number): boolean | undefined {
  const accuracy = accuracyOf(run.score);
  if (needed !== undefined) return accuracy >= needed;
  if (run.place.startsWith("hard:")) return accuracy >= params.hard.accuracy;
  if (run.place.startsWith("exam:"))
    return accuracy >= params.exam.accuracy && run.score.kept >= params.exam.letters;
  return undefined;
}

export const app = new App();

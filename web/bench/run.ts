/**
 * Measures the path from the key press to the changed page.
 *
 *   pnpm bench              the gate, on the page of a lesson: no layout, few elements, 1 ms of our own work
 *   pnpm bench looks        the same page with every ball and every typeface of the shop
 *   pnpm bench surfaces     compares ways to draw the text, in every browser
 *
 * Counts come from Chromium traces and are exact. Times depend on the machine,
 * so they are always read against the `blank` surface, which draws nothing.
 */
import { readdirSync } from "node:fs";
import {
  type Browser,
  type BrowserType,
  type Page,
  chromium,
  firefox,
  webkit,
} from "@playwright/test";
import { build, preview } from "vite";
import { ItalianKeyboard } from "../tests/italian-keyboard.ts";
import type { Sample } from "./samples.ts";
import type { SurfaceName } from "./surfaces.ts";
import { benchText } from "./text.ts";
import { type Counts, countWork } from "./trace.ts";

const KEYS = 200;
/** Milliseconds of our own code for each key press, at the 95th percentile. */
const WORK_LIMIT = 1;
/** Times wait for a quiet moment of the machine; slow code is slow every time. */
const ATTEMPTS = 3;
/** One press in twenty is wrong: mistakes are drawn differently. */
const MISTAKE_EVERY = 20;
/** Elements whose style a key press may change on the page of a lesson. */
const ELEMENTS_LIMIT = 24;

interface Run {
  browser: string;
  surface: SurfaceName | "lesson";
  length: number;
  /** Nothing wrong: a mistake brings a line of words, and after its frame that is a layout. */
  clean?: boolean;
  ball?: string;
  typeface?: string;
}

interface Result extends Run {
  samples: Sample[];
  counts?: Counts;
}

const percentile = (values: number[], share: number) =>
  values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * share)] ?? Number.NaN;

const ms = (value: number) => Number(value.toFixed(2));

/** Between 25 and 45 ms, never in step with the screen, the same on every run. */
function* pauses(): Generator<number> {
  let state = 1;
  for (;;) {
    state = (state * 48_271) % 2_147_483_647;
    yield 25 + (state % 21);
  }
}

/** After a wrong key comes the right one: in a lesson the ball waits for it. */
function* keysOf(text: string, clean = false): Generator<string> {
  let pressed = 0;
  for (const character of text) {
    if (!clean && pressed % MISTAKE_EVERY === MISTAKE_EVERY - 1) {
      pressed += 1;
      yield "x";
    }
    pressed += 1;
    yield character;
  }
}

async function typeKeys(page: Page, press: (key: string) => Promise<void>, keys: Iterable<string>) {
  const pause = pauses();
  let pressed = 0;
  for (const key of keys) {
    if (pressed === KEYS) return;
    pressed += 1;
    await press(key);
    await page.waitForTimeout(pause.next().value ?? 30);
  }
}

async function measure(browser: Browser, address: string, run: Run): Promise<Result> {
  const page = await browser.newPage();
  const file = run.surface === "lesson" ? "lesson.html" : "";
  const { surface, ball, typeface } = run;
  const asked = {
    surface,
    length: `${run.length}`,
    ...(ball && { ball }),
    ...(typeface && { typeface }),
  };
  await page.goto(`${address}${file}?${new URLSearchParams(asked).toString()}`);
  await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 5000 });
  const keys = keysOf(benchText(run.length), run.clean);
  let counts: Counts | undefined;
  if (run.browser === "chromium") {
    const keyboard = await ItalianKeyboard.connect(page);
    await browser.startTracing(page, { categories: ["devtools.timeline"] });
    await typeKeys(page, (key) => keyboard.press(key), keys);
    counts = countWork(await browser.stopTracing());
  } else {
    // Other browsers only take keys of a US keyboard: accents become mistakes.
    await typeKeys(
      page,
      (key) => page.keyboard.press(/[\u0021-\u007E ]/u.test(key) ? key : "x"),
      keys,
    );
  }
  const samples = await page.evaluate(() => window.samples);
  await page.close();
  return { ...run, samples, ...(counts ? { counts } : {}) };
}

function report(results: Result[]): void {
  console.table(
    results.map(({ browser, surface, length, clean, ball, typeface, samples, counts }) => {
      const work = samples.map((sample) => sample.work);
      const painted = samples.map((sample) => sample.painted);
      return {
        browser,
        surface,
        length,
        ...(clean && { clean }),
        ...(ball && { ball, typeface }),
        "work p50": ms(percentile(work, 0.5)),
        "work p95": ms(percentile(work, 0.95)),
        "painted p50": ms(percentile(painted, 0.5)),
        "painted p95": ms(percentile(painted, 0.95)),
        ...(counts && { layouts: counts.layouts, "elements per key": counts.elementsPerKey }),
      };
    }),
  );
}

/** Compares the counts with fixed limits: what the engine wastes is also in `blank`. */
function wasted(blank: Counts | undefined, lesson: Counts | undefined): string[] {
  if (blank?.keys !== KEYS || lesson?.keys !== KEYS) {
    return [`Expected ${KEYS} key presses in each trace.`];
  }
  const problems: string[] = [];
  if (blank.layouts > 0 || lesson.layouts > 0) problems.push("A key press must cause no layout.");
  const drawn = lesson.elementsPerKey - blank.elementsPerKey;
  if (blank.elementsPerKey > 0.1 || drawn > ELEMENTS_LIMIT) {
    problems.push(`A key press must restyle ${ELEMENTS_LIMIT} elements at most.`);
  }
  if (drawn < 1.5) problems.push("The keys did not reach the text.");
  return problems;
}

async function gate(address: string): Promise<string[]> {
  let work = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < ATTEMPTS && work > WORK_LIMIT; attempt++) {
    const results = await runAll(address, chromium, [
      { surface: "blank", length: 300, clean: true },
      { surface: "lesson", length: 300, clean: true },
      { surface: "lesson", length: 300 },
    ]);
    report(results);
    const [blank, clean, lesson] = results;
    const problems = wasted(blank?.counts, clean?.counts);
    if (problems.length > 0) return problems;
    work = percentile(lesson?.samples.map((sample) => sample.work) ?? [], 0.95);
  }
  return work > WORK_LIMIT
    ? [`Our own work must stay within ${WORK_LIMIT} ms at the 95th percentile.`]
    : [];
}

/** Names of the files in a folder that match, without their ending. */
const namesIn = (folder: string, kind: RegExp): string[] =>
  readdirSync(new URL(folder, import.meta.url)).flatMap((file) => kind.exec(file)?.[1] ?? []);

/** Every look is worn once: they do not disturb each other. */
async function looks(address: string): Promise<string[]> {
  const balls = namesIn("../public/looks", /^(ball\..+)\.svg$/u);
  const typefaces = namesIn("../src/look/fonts/shop", /^(.+)\.woff2$/u);
  const runs = balls.map((ball, index) => ({
    surface: "lesson" as const,
    length: 300,
    clean: true,
    ball,
    typeface: `typeface.${typefaces[index % typefaces.length]}`,
  }));
  const results = await runAll(address, chromium, [{ surface: "blank", length: 300 }, ...runs]);
  report(results);
  const [blank, ...worn] = results;
  return worn.flatMap(({ ball, counts }) =>
    wasted(blank?.counts, counts).map((problem) => `${ball}: ${problem}`),
  );
}

async function runAll(address: string, type: BrowserType, runs: Omit<Run, "browser">[]) {
  const browser = await type.launch(type === chromium ? { channel: "chromium" } : {});
  const results: Result[] = [];
  // One at a time: two pages of the same browser would disturb each other.
  for (const run of runs)
    results.push(await measure(browser, address, { browser: type.name(), ...run }));
  await browser.close();
  return results;
}

const [mode = "gate", ...only] = process.argv.slice(2);
await build({ configFile: "bench/vite.config.ts", logLevel: "warn" });
const server = await preview({ configFile: "bench/vite.config.ts", logLevel: "warn" });
const address = server.resolvedUrls?.local[0];
if (!address) throw new Error("the bench server did not start");

try {
  if (mode === "surfaces") {
    const surfaces = ["blank", "spans", "highlight", "canvas", "lesson"] as const;
    const runs = [300, 1500].flatMap((length) => surfaces.map((surface) => ({ surface, length })));
    const types = [chromium, firefox, webkit].filter(
      (type) => only.length === 0 || only.includes(type.name()),
    );
    const results = await Promise.all(types.map((type) => runAll(address, type, runs)));
    report(results.flat());
  } else {
    const problems = await (mode === "looks" ? looks : gate)(address);
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) process.exitCode = 1;
  }
} finally {
  await server.close();
}

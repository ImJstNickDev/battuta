/**
 * Measures the path from the key press to the changed page.
 *
 *   pnpm bench              the gate, on the page of a lesson: no layout, few elements, 1 ms of our own work
 *   pnpm bench looks        the same page with every ball and every typeface of the shop
 *
 * Counts come from Chromium traces and are exact. Times depend on the machine,
 * so they are always read against the `blank` page, which draws nothing.
 */
import { readdirSync } from "node:fs";
import { type Browser, chromium } from "@playwright/test";
import { build, preview } from "vite";
import { ItalianKeyboard } from "../tests/italian-keyboard.ts";
import type { Sample } from "./samples.ts";
import { CODE, TEXT } from "./text.ts";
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
  what: "blank" | "lesson";
  /** Nothing wrong: a mistake brings a line of words, and after its frame that is a layout. */
  clean?: boolean;
  /** The longest text or code, the largest letters, and the speed counted beside them. */
  long?: "words" | "code";
  ball?: string;
  typeface?: string;
}

interface Result extends Run {
  samples: Sample[];
  counts: Counts;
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

async function measure(browser: Browser, address: string, run: Run): Promise<Result> {
  const { what, clean, long, ball, typeface } = run;
  const page = await browser.newPage();
  const file = what === "lesson" ? "lesson.html" : "";
  const asked = Object.entries({ long, ball, typeface }).filter((pair): pair is [string, string] =>
    Boolean(pair[1]),
  );
  await page.goto(`${address}${file}?${new URLSearchParams(asked).toString()}`);
  await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 5000 });
  const keyboard = await ItalianKeyboard.connect(page);
  await browser.startTracing(page, { categories: ["devtools.timeline"] });
  const pause = pauses();
  let pressed = 0;
  for (const key of keysOf(long === "code" ? CODE.replaceAll(/^ +/gmu, "") : TEXT, clean)) {
    if (pressed === KEYS) break;
    pressed += 1;
    await keyboard.press(key);
    await page.waitForTimeout(pause.next().value ?? 30);
  }
  const counts = countWork(await browser.stopTracing());
  const samples = await page.evaluate(() => window.samples);
  await page.close();
  return { ...run, samples, counts };
}

function report(results: Result[]): void {
  console.table(
    results.map(({ what, clean, long, ball, typeface, samples, counts }) => {
      const work = samples.map((sample) => sample.work);
      const painted = samples.map((sample) => sample.painted);
      return {
        what,
        ...(clean && { clean }),
        ...(long && { long }),
        ...(ball && { ball, typeface }),
        "work p50": ms(percentile(work, 0.5)),
        "work p95": ms(percentile(work, 0.95)),
        "painted p50": ms(percentile(painted, 0.5)),
        "painted p95": ms(percentile(painted, 0.95)),
        layouts: counts.layouts,
        "elements per key": counts.elementsPerKey,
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
    const results = await runAll(address, [
      { what: "blank", clean: true },
      { what: "lesson", clean: true },
      { what: "lesson" },
      { what: "lesson", clean: true, long: "words" },
      { what: "lesson", clean: true, long: "code" },
    ]);
    report(results);
    const [blank, clean, lesson, ...long] = results;
    const problems = [clean, ...long].flatMap((one) => wasted(blank?.counts, one?.counts));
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
    what: "lesson" as const,
    clean: true,
    ball,
    typeface: `typeface.${typefaces[index % typefaces.length]}`,
  }));
  const results = await runAll(address, [{ what: "blank" }, ...runs]);
  report(results);
  const [blank, ...worn] = results;
  return worn.flatMap(({ ball, counts }) =>
    wasted(blank?.counts, counts).map((problem) => `${ball}: ${problem}`),
  );
}

async function runAll(address: string, runs: Run[]): Promise<Result[]> {
  const browser = await chromium.launch({ channel: "chromium" });
  const results: Result[] = [];
  // One at a time: two pages of the same browser would disturb each other.
  for (const run of runs) results.push(await measure(browser, address, run));
  await browser.close();
  return results;
}

await build({ configFile: "bench/vite.config.ts", logLevel: "warn" });
const server = await preview({ configFile: "bench/vite.config.ts", logLevel: "warn" });
const address = server.resolvedUrls?.local[0];
if (!address) throw new Error("the bench server did not start");

try {
  const problems = await (process.argv[2] === "looks" ? looks : gate)(address);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exitCode = 1;
} finally {
  await server.close();
}

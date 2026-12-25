import { type Page, expect, test } from "@playwright/test";
import type { Settings } from "../src/model.ts";
import { ItalianKeyboard } from "./italian-keyboard.ts";
import { plays } from "./sound.ts";

// The page of a lesson with a text of ours: only the app during development can show one.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

const TEXT = "Perché il gatto dorme già così tanto? Sarà l'età, o forse è più furbo di noi.";

interface Asked {
  lines?: string;
  manner?: "stop" | "flow" | "word";
  layout?: string;
  game?: "rain" | "echo" | "beat";
  seconds?: string;
  code?: string;
  usual?: string;
}

const field = (page: Page) => page.getByLabel(/^Type the (text here|falling words)$/);

async function open(page: Page, asked: Asked = {}): Promise<void> {
  await page.goto(`/look/lesson?${new URLSearchParams({ lines: TEXT, ...asked }).toString()}`);
  await expect(field(page)).toBeFocused();
}

/** What the page gives back at the end. */
async function written(page: Page) {
  const text = await page.locator("output").textContent();
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it comes from our own page
  return JSON.parse(text ?? "") as {
    lines: string[];
    strokes: { key: string }[];
    words?: { taken: number; all: number };
  };
}

const keysOf = async (page: Page) => (await written(page)).strokes.map(({ key }) => key).join("");

/** Letters behind the ball. */
const behind = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".light span")].findIndex((cell) =>
      cell.classList.contains("now"),
    ),
  );

/** What somebody has chosen in the settings, or wears from the shop. */
const choose = (page: Page, wanted: Partial<Settings>) =>
  page.evaluate(async (asked) => {
    const path = "/src/state/app.svelte.ts";
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the app of this very page
    const { app } = (await import(path)) as typeof import("../src/state/app.svelte.ts");
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the keys of what was asked
    for (const key of Object.keys(asked) as (keyof Settings)[]) app.set(key, asked[key] as never);
  }, wanted);

/** The letter that waits, and those that went wrong on the way. */
const waiting = (page: Page) => page.locator(".light .wrong");
const wrong = (page: Page) => page.locator(".dark .wrong");
const slipped = (page: Page) => page.locator(".dark .slipped");
const note = (page: Page, text: string | RegExp) =>
  page.locator(".notes p").filter({ hasText: text });

test.describe("a mistake", () => {
  test("holds the ball, and nobody can miss it", async ({ page }) => {
    await open(page, { lines: "il gatto dorme" });
    await page.keyboard.type("il gs");
    await expect(waiting(page)).toHaveText("a");
    await expect(note(page, "You pressed s. Press a.")).toBeVisible();
    // Nothing goes on, whatever comes.
    await page.keyboard.type("tto dorme");
    expect(await behind(page)).toBe(4);
    await expect(note(page, "Look at the screen")).toBeVisible();
    await page.keyboard.type("a");
    await expect(waiting(page)).toHaveCount(0);
    await expect(slipped(page)).toHaveText("a");
    await expect(note(page, "Look at the screen")).toBeHidden();
    expect(await behind(page)).toBe(5);
  });

  test("shows the right finger at once, without waiting for a pause", async ({ page }) => {
    await open(page, { lines: "il gatto dorme", usual: "20" });
    await page.keyboard.type("i");
    const before = await page.locator(".guide").innerHTML();
    await page.keyboard.type("s");
    await expect.poll(() => page.locator(".guide").innerHTML(), { timeout: 700 }).not.toBe(before);
  });

  test("says that the word starts again", async ({ page }) => {
    await open(page, { lines: "il gatto dorme", manner: "word" });
    await page.keyboard.type("il gats");
    await expect(waiting(page)).toHaveText("t");
    await expect(note(page, "The word starts again.")).toBeVisible();
    expect(await behind(page)).toBe(3);
    await page.keyboard.type("gatto dorme");
    expect(await keysOf(page)).toBe("il gatsgatto dorme");
  });

  test("says that a letter was skipped, when the text is put right", async ({ page }) => {
    await open(page, { lines: "il gatto dorme", manner: "flow" });
    await page.keyboard.type("il gtto d");
    await expect(note(page, "You skipped a letter")).toBeVisible();
    expect(await behind(page)).toBe(10);
  });

  test("is shown and counts even when corrected", async ({ page }) => {
    await open(page, { manner: "flow" });
    await page.keyboard.type("Pwr");
    await expect(wrong(page)).toHaveText("e");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await expect(wrong(page)).toHaveCount(0);
    await page.keyboard.type(TEXT.slice(1, 4));
    await expect(slipped(page)).toHaveText("e");
  });
});

test.describe("every keyboard", () => {
  test("types a whole Italian text with real key presses", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium accepts keys of another layout");
    await open(page);
    const keyboard = await ItalianKeyboard.connect(page);
    await keyboard.type(TEXT);
    expect(await keysOf(page)).toBe(TEXT);
  });

  test("accepts characters that arrive without a key press", async ({ page }) => {
    await open(page);
    await page.keyboard.type(TEXT);
    expect(await keysOf(page)).toBe(TEXT);
  });

  test("holding a key types it once", async ({ page }) => {
    await open(page);
    for (let press = 0; press < 5; press++) await page.keyboard.down("P");
    await page.keyboard.up("P");
    await page.keyboard.type("er");
    expect(await behind(page)).toBe(3);
    await expect(slipped(page)).toHaveCount(0);
  });

  test("erases a whole word", async ({ page }) => {
    await open(page, { manner: "flow" });
    await page.keyboard.type("Perché ix");
    await expect(wrong(page)).toHaveText("l");
    const mac = await page.evaluate(() => navigator.platform.startsWith("Mac"));
    await page.keyboard.press(mac ? "Alt+Backspace" : "Control+Backspace");
    expect(await behind(page)).toBe(7);
    await expect(wrong(page)).toHaveCount(0);
  });

  test("types the characters of AltGr", async ({ page }) => {
    await open(page, { lines: "a@b@c", layout: "it-windows" });
    await page.keyboard.type("a");
    // No browser lets a test press AltGr, so these events are made by hand. Some
    // systems report it as Ctrl and Alt together.
    const press = (init: { code: string; ctrlKey?: boolean; altKey?: boolean }) =>
      field(page).evaluate((element, more) => {
        const key = { key: "@", modifierAltGraph: true, bubbles: true, cancelable: true };
        element.dispatchEvent(new KeyboardEvent("keydown", { ...key, ...more }));
      }, init);
    await press({ code: "Semicolon" });
    await page.keyboard.type("b");
    await press({ code: "KeyQ", ctrlKey: true, altKey: true });
    expect(await behind(page)).toBe(4);
    await expect(slipped(page)).toHaveCount(0);
  });

  test("types a letter made with a dead key once", async ({ page }) => {
    await open(page, { lines: "Perché il gatto" });
    await page.keyboard.type("Perch");
    // Events made by hand, in the order of systems that cannot run here.
    const left = await field(page).evaluate((element) => {
      const press = (key: string, code: string, keyCode = 0) =>
        element.dispatchEvent(
          new KeyboardEvent("keydown", { key, code, keyCode, bubbles: true, cancelable: true }),
        );
      // Safari sends the key after the letter it made.
      element.dispatchEvent(new CompositionEvent("compositionend", { data: "é", bubbles: true }));
      press("é", "KeyE", 229);
      // Windows says "t" where the text will be "'t": the browser must write it.
      press("Dead", "Quote");
      return press("t", "KeyT");
    });
    expect(left).toBe(true);
    expect(await behind(page)).toBe(6);
    await expect(waiting(page)).toHaveCount(0);
  });

  test("shortcuts are left to the browser", async ({ page }) => {
    await open(page);
    // The window hears a key after the field, which may have cancelled it.
    const cancelled = await page.evaluateHandle(() => {
      const keys: string[] = [];
      addEventListener("keydown", (event) => event.defaultPrevented && keys.push(event.code));
      return keys;
    });
    await page.keyboard.press("Control+KeyC");
    await page.keyboard.press("Alt+KeyD");
    expect(await cancelled.jsonValue()).toEqual([]);
    await page.keyboard.press("Tab");
    expect(await behind(page)).toBe(0);
    await expect(waiting(page)).toHaveCount(0);
    await expect(field(page)).not.toBeFocused();
  });

  test("a menu opened with Alt does not block its key", async ({ page }) => {
    await open(page, { lines: "pane" });
    // The menu keeps the `keyup`, and the page never hears it.
    await field(page).evaluate((element) => {
      const menu = { key: "p", code: "KeyP", altKey: true, bubbles: true };
      element.dispatchEvent(new KeyboardEvent("keydown", menu));
    });
    await page.keyboard.type("p");
    expect(await behind(page)).toBe(1);
  });
});

test.describe("the window", () => {
  test("follows the hand when the text does not fit in it", async ({ page }) => {
    // A window of 1280 by 720 at 400% zoom.
    await page.setViewportSize({ width: 320, height: 180 });
    await open(page);
    await page.keyboard.type(TEXT.slice(0, -1));
    await expect(page.locator(".light .now")).toBeInViewport({ ratio: 1 });
  });

  test("says how to continue when the keys go elsewhere", async ({ page }) => {
    await open(page, { lines: "il gatto dorme" });
    const lost = page.getByText("Click here or press space to continue");
    await expect(lost).toBeHidden();
    await page.keyboard.type("il");
    await field(page).evaluate((element) => element.blur());
    await expect(lost).toBeVisible();
    // The space brings back, and is not a letter.
    await page.keyboard.press("Space");
    await expect(field(page)).toBeFocused();
    await expect(lost).toBeHidden();
    expect(await behind(page)).toBe(2);
    await field(page).evaluate((element) => element.blur());
    await page.mouse.click(400, 250);
    await expect(field(page)).toBeFocused();
  });
});

test.describe("leaving", () => {
  test("at once, while nothing would be lost", async ({ page }) => {
    await open(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("output")).toHaveText("left");
  });

  test("only after it was said that the stop does not count", async ({ page }) => {
    await open(page, { lines: "il gatto dorme" });
    await page.keyboard.type("il");
    await page.keyboard.press("Escape");
    await expect(note(page, "this exercise won’t count")).toBeVisible();
    // Whoever goes on typing has answered.
    await page.keyboard.type(" g");
    await expect(note(page, "this exercise won’t count")).toBeHidden();
    expect(await behind(page)).toBe(4);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.locator("output")).toHaveText("left");
  });
});

test("who listens hears the letter and the way to it, in the pauses only", async ({ page }) => {
  await open(page, { lines: "fjf jfj", layout: "it-windows" });
  const status = page.getByRole("main").getByRole("status");
  await expect(status).toHaveText("f j f, j f j. f: left index finger, home row.");
  await status.evaluate((element) => {
    const said: (string | null)[] = [];
    Object.assign(globalThis, { said });
    const watch = { childList: true, characterData: true, subtree: true };
    new MutationObserver(() => said.push(element.textContent)).observe(element, watch);
  });
  await page.keyboard.type("fjf", { delay: 60 });
  await expect(status).toHaveText("the space bar: thumb.");
  await page.keyboard.type(" k");
  await expect(status).toHaveText(/^You pressed k\. Press j\. .*j: right index finger/);
  const said = await page.evaluate(() => Reflect.get(globalThis, "said") as unknown);
  expect(said).toHaveLength(2);
});

test("code goes on with Enter, and its indentation takes care of itself", async ({ page }) => {
  await open(page, { lines: "if (a) {|  b();|}", code: "" });
  await page.keyboard.type("if (a) {");
  await expect(page.locator(".gap b")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("b();");
  await page.keyboard.press("Enter");
  await page.keyboard.type("}");
  expect(await keysOf(page)).toBe("if (a) {\nb();\n}");
});

test("a sprint ends with its time, which stops with the hands away", async ({ page }) => {
  await open(page, { seconds: "2" });
  await page.keyboard.type("Per");
  await field(page).evaluate((element) => element.blur());
  await page.waitForTimeout(2200);
  await expect(field(page)).toBeAttached();
  await page.keyboard.press("Space");
  await page.keyboard.type("ch");
  expect(await keysOf(page)).toBe("Perch");
});

test("the echo hides the word, and counts those that were remembered", async ({ page }) => {
  await open(page, { lines: "sole mare", game: "echo" });
  const shown = () =>
    page.evaluate(() => getComputedStyle(document.querySelector(".light .sheet")!).color);
  const ink = await shown();
  await page.keyboard.type("s");
  await expect.poll(shown).not.toBe(ink);
  await page.keyboard.type("xole ");
  await expect.poll(shown).toBe(ink);
  await page.keyboard.type("mare");
  const { words, lines } = await written(page);
  expect(words).toEqual({ taken: 1, all: 2 });
  expect(lines).toEqual(["sole", "mare"]);
});

test("the beat counts the letters on time", async ({ page }) => {
  await open(page, { lines: "fjfjfjfjfj", game: "beat", usual: "200" });
  for (const key of "fjfjfjfjfj") {
    await page.keyboard.type(key);
    await page.waitForTimeout(395);
  }
  const { words } = await written(page);
  expect(words?.all).toBe(10);
  expect(words?.taken).toBeGreaterThan(6);
});

test("the first word of the rain waits for its first letter", async ({ page }) => {
  await open(page, { lines: "casa|sole|luna|mare", game: "rain", usual: "20" });
  const word = page.locator(".drop.falling").first();
  await expect(word).toHaveText("casa");
  const place = async () => (await word.boundingBox())?.y;
  const before = await place();
  await page.waitForTimeout(300);
  expect(await place()).toBe(before);
  await page.keyboard.type("cxa");
  await expect(page.locator(".drop .ball")).toBeVisible();
  await page.keyboard.type("sa");
  await expect(page.locator(".rain header .count")).toContainText("word caught");
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const type = async (page: Page) =>
  page.keyboard.type((await page.locator("#text").textContent()) ?? "");
/** Room between what comes next and the space bar below it. */
const spare = async (page: Page) => {
  const [text, bar] = [page.locator("#next h2, #next p"), page.locator("#next button")];
  const boxes = await Promise.all((await text.all()).map((one) => one.boundingBox()));
  const foot = Math.max(...boxes.map((box) => (box ? box.y + box.height : 0)));
  return ((await bar.boundingBox())?.y ?? 0) - foot;
};

test.describe("from one stop to the next", () => {
  test("one thing at a time, and no space too many skips it", async ({ page }) => {
    await page.goto("/type/stop:en.fj.1?as=nobody");
    await expect(field(page)).toBeFocused();
    // The bar that opened the page, pressed twice.
    await page.keyboard.press("Space");
    await type(page);
    await expect(title(page)).toHaveText("First stop!");
    await expect(title(page)).toBeFocused();
    await expect(title(page)).toHaveAccessibleDescription(/one point.*Press space to continue/s);
    await page.keyboard.press("Space");
    await expect(title(page)).toHaveText("First stop!");
    // Whoever types on has not seen the page yet.
    for (let word = 0; word < 5; word++) await page.keyboard.type("for ", { delay: 60 });
    await expect(title(page)).toHaveText("First stop!");
    // A key that somebody still holds is not an answer.
    await page.waitForTimeout(800);
    for (let press = 0; press < 5; press++) await page.keyboard.down("Space");
    await expect(title(page)).toHaveText("First stop!");
    await page.keyboard.up("Space");
    await expect(title(page)).toHaveText("The first day!");
    await page.waitForTimeout(800);
    await page.keyboard.press("Space");
    await expect(page).toHaveURL(/\/type\/stop:en\.fj\.2$/);
    await expect(field(page)).toBeFocused();
    expect(await behind(page)).toBe(0);
  });

  test("a letter still held does not type into the next text", async ({ page }) => {
    await page.goto("/type/stop:en.fj.1?as=nobody");
    await expect(field(page)).toBeFocused();
    await type(page);
    await expect(title(page)).toHaveText("First stop!");
    await page.waitForTimeout(800);
    await page.keyboard.press("Space");
    await expect(title(page)).toHaveText("The first day!");
    await page.waitForTimeout(800);
    await page.keyboard.down("x");
    await page.keyboard.press("Space");
    await expect(page).toHaveURL(/\/type\/stop:en\.fj\.2$/);
    await expect(field(page)).toBeFocused();
    await page.keyboard.down("x");
    expect(await behind(page)).toBe(0);
    await expect(waiting(page)).toHaveCount(0);
    await page.keyboard.up("x");
  });

  test("the notes fall with the stars, and what was bought in the shop is there", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const seen = { sound: 0, star: 0, faded: 0 };
      Object.assign(globalThis, { seen });
      // oxlint-disable-next-line typescript/unbound-method -- called with `this` below
      const { start } = AudioBufferSourceNode.prototype;
      AudioBufferSourceNode.prototype.start = function (when = 0) {
        seen.sound ||= performance.now() + 1000 * Math.max(0, when - this.context.currentTime);
        start.call(this, when);
      };
      // oxlint-disable-next-line typescript/unbound-method -- called with `this` below
      const { setTargetAtTime } = AudioParam.prototype;
      AudioParam.prototype.setTargetAtTime = function (...asked) {
        seen.faded += 1;
        return setTargetAtTime.apply(this, asked);
      };
      new MutationObserver(() => {
        if (document.querySelector(".arrival li.done")) seen.star ||= performance.now();
      }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    const seen = () =>
      page.evaluate(
        () =>
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written just above
          (globalThis as unknown as { seen: { sound: number; star: number; faded: number } }).seen,
      );
    await page.goto("/type/stop:en.fj.1?as=nobody");
    await expect(field(page)).toBeFocused();
    await choose(page, {
      party: "party.curtain",
      sounds: { keys: false, mistake: false, end: true },
    });
    // As for whoever opens a lesson with the sounds already on: they are made before the end.
    await page.evaluate(async () => {
      const path = "/src/state/sounds.ts";
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the sounds of this very page
      const { prepareSounds } = (await import(path)) as typeof import("../src/state/sounds.ts");
      await prepareSounds();
    });
    await type(page);
    await expect(title(page)).toHaveText("First stop!");
    await expect(page.locator(".party path, .party i").first()).toBeVisible();
    const { sound, star, faded } = await seen();
    const heard = await plays(page);
    // Less than one jump, also on a busy computer.
    if (heard) expect(Math.abs(sound - star)).toBeLessThan(360);
    // Whoever goes on leaves the sound there.
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL("/");
    if (heard) await expect.poll(async () => (await seen()).faded).toBeGreaterThan(faded);
  });

  test("the trail that was bought is there after a speed test too", async ({ page }) => {
    await page.goto("/type/test:25w?as=nobody");
    await expect(field(page)).toBeFocused();
    await choose(page, { trail: "trail.ribbon" });
    await type(page);
    await expect(title(page)).toHaveText(/words a minute$/);
    await expect(page.locator(".steps > div")).toBeAttached();
  });

  test("whoever jumps over a unit can jump over what comes next", async ({ page }) => {
    await page.goto("/?as=sixtieth");
    await page.getByRole("button", { name: "I know this already" }).click();
    await page.getByRole("button", { name: "Skip this unit" }).click();
    await expect(field(page)).toBeFocused();
    const first = page.url();
    await type(page);
    await expect(title(page)).toHaveText("Challenge won!");
    // With no way back to the path, where the same question would come again.
    await page.getByRole("button", { name: /^Skip / }).click();
    // What was won is told in between.
    const next = page.getByRole("button", { name: "Press space to continue" });
    await expect(async () => {
      await next.click({ timeout: 500 }).catch(() => {});
      expect(page.url()).not.toBe(first);
    }).toPass();
    await expect(page).toHaveURL(/\/type\/skip:en\./);
    await expect(field(page)).toBeFocused();
  });

  test("a lost challenge asks for another try, and says once how much is missing", async ({
    page,
  }) => {
    await page.goto("/type/skip:en.dk?as=first");
    await expect(field(page)).toBeFocused();
    const text = (await page.locator("#text").textContent()) ?? "";
    await page.keyboard.type(text.replaceAll("k", "xk"));
    await expect(title(page)).toHaveAccessibleDescription(/You need 90.*Press space to try again/s);
    expect(await spare(page)).toBeGreaterThan(0);
  });

  test("a long name leaves room for the space bar", async ({ page }) => {
    await page.goto("/type/skip:en.common-100?as=first");
    await expect(field(page)).toBeFocused();
    await type(page);
    await expect(page.locator("#next")).toContainText("The next 300 words");
    for (const [width, height] of [
      [1280, 720],
      [1440, 900],
      [1024, 576],
      [700, 900],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => spare(page), { message: `${width}` }).toBeGreaterThan(0);
    }
  });

  test("Escape goes back to the path from the end", async ({ page }) => {
    await page.goto("/type/stop:en.fj.1?as=nobody");
    await expect(field(page)).toBeFocused();
    await type(page);
    await expect(title(page)).toHaveText("First stop!");
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL("/");
  });

  test("a closed stop leads back to the path", async ({ page }) => {
    // Whoever has never typed would find the questions of the first visit there.
    await page.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));
    await page.goto("/type/stop:en.fj.5?as=nobody");
    await expect(page).toHaveURL("/");
  });
});

test("the digits come from the keypad for whoever wants them there", async ({ page }) => {
  await page.goto("/path/en.numbers.d456?as=finished");
  await page.getByRole("button", { name: "Use the keypad" }).click();
  await expect(page.getByRole("button", { name: "Use the number row" })).toBeVisible();
  // The space bar begins at once: it does not press that word again.
  await page.keyboard.press("Space");
  await expect(field(page)).toBeFocused();
  await expect(page.getByText(/^Middle finger on 5/).last()).toBeVisible();
  const [digit = "", then = ""] = (await page.locator("#text").textContent()) ?? "";
  await page.keyboard.type(digit);
  await expect(page.getByText(`${then}: `).filter({ hasText: "on the keypad" })).toBeAttached();
});

test("changes language and remembers it", async ({ page }) => {
  await page.goto("/type/stop:en.fj.1?as=nobody");
  await expect(field(page)).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  // The page is read again under the hands of whoever asks.
  const spoken = page.waitForEvent("load");
  await page
    .evaluate(async () => {
      const path = "/src/state/app.svelte.ts";
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the app of this very page
      const { app } = (await import(path)) as typeof import("../src/state/app.svelte.ts");
      app.set("locale", "it");
    })
    .catch(() => {});
  await spoken;
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByLabel("Scrivi qui il testo")).toBeFocused();
});

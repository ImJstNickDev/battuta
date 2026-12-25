import type { Page } from "@playwright/test";
import { zipOf } from "../src/learn/zip-fixture.ts";
import { expect, field, says, test, textOf, title } from "./app.ts";

test.beforeEach(({ page }) => says(page));

const text = (page: Page) => page.locator("#text");

async function type(page: Page): Promise<string> {
  const all = await textOf(page);
  await page.keyboard.type(all);
  return all;
}

test("a speed test, the same text again, and then a new one", async ({ page }) => {
  await page.goto("/free");
  await page.getByRole("radio", { name: "25", exact: true }).check();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/type/test:25w");
  const first = await type(page);
  expect(first.split(" ")).toHaveLength(25);
  await expect(title(page)).toHaveText(/words a minute$/);
  await expect(page.getByText("3 more tests like this one")).toBeVisible();

  await page.getByRole("button", { name: "Try the same text again" }).click();
  // The first run of a day has something else to say before.
  await expect(title(page)).toHaveText("The first day!");
  await page.getByRole("button", { name: "Press space to continue" }).click();
  expect(await type(page)).toBe(first);
  await expect(page.getByText("doesn’t change your usual speed")).toBeVisible();

  // What was done last is the first thing to do.
  await page.goto("/free");
  await expect(page.getByRole("radio", { name: "25", exact: true })).toBeChecked();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/type/test:25w");
  await expect(text(page)).not.toHaveText(first);
});

test("the arrows go from one thing to the next, and the space bar starts it", async ({ page }) => {
  await page.goto("/free");
  await page.getByRole("radio", { name: "Speed test" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Press space to add a text" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Rain" })).toBeChecked();
  await expect(page.getByText("before they hit the ground")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/type/game:rain.1");
});

const chapter = (name: string, words: string) =>
  `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${name}</title></head>
  <body><h1>${name}</h1>${Array.from({ length: 40 }, (_, at) => `<p>${at + 1} ${words}</p>`).join("")}</body></html>`;

const BOOK = {
  mimetype: "application/epub+zip",
  "META-INF/container.xml": `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
    <rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles>
  </container>`,
  "book.opf": `<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title>The lamp</dc:title><dc:creator>Ada Ferri</dc:creator>
    </metadata>
    <manifest>
      <item id="one" href="one.xhtml" media-type="application/xhtml+xml"/>
      <item id="two" href="two.xhtml" media-type="application/xhtml+xml"/>
    </manifest>
    <spine><itemref idref="one"/><itemref idref="two"/></spine>
  </package>`,
  "one.xhtml": chapter("The stairs", "She went up with the lamp in her hand."),
  "two.xhtml": chapter("The roof", "The whole town was dark."),
};

test("a book of one's own keeps its place until it is removed", async ({ page }) => {
  await page.goto("/free/text");
  await page.getByLabel("Open a text file or an EPUB book").setInputFiles({
    name: "lamp.epub",
    mimeType: "application/epub+zip",
    buffer: Buffer.from(await zipOf(BOOK, ["mimetype"])),
  });
  await expect(title(page)).toHaveText("The lamp");
  const own = page.url();
  await expect(page.getByRole("radio", { name: "The roof" })).toBeVisible();

  await page.keyboard.press("Space");
  expect(await type(page)).toMatch(/^1 She went up/u);
  await expect(page.getByText("The next page")).toBeVisible();
  await page.goto(own);
  await expect(page.getByText(/You’re at [\d.]+%/)).toBeVisible();
  await page.keyboard.press("Space");
  await expect(text(page)).toHaveText(/^[2-9] She went up/);

  await page.goto("/free");
  await expect(page.getByText(/You’re at [1-9]/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Press space to continue" })).toBeVisible();

  await page.goto(own);
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove the text" }).click();
  await expect(page).toHaveURL("/free");
  await expect(page.getByRole("radio", { name: "Your texts" })).toBeVisible();
  await expect(page.getByText("The lamp")).toHaveCount(0);
});

test("Esc together with the last letter: the text counts once", async ({ page }) => {
  await page.goto("/free/text");
  await page
    .getByLabel("Or paste it here")
    .fill("She went up with the lamp in her hand, and the whole town was dark.");
  await page.getByRole("button", { name: "Add this text" }).click();
  const ends = [
    [".", "Escape"],
    ["Escape", "."],
  ];
  for (const [round, keys] of ends.entries()) {
    await page.getByRole("button", { name: "Press space to start" }).click();
    await page.keyboard.type((await textOf(page)).slice(0, -1));
    // Two fingers: the second one does not wait for the first.
    await Promise.all(keys.map((key) => page.keyboard.press(key)));
    await expect(page).toHaveURL("/free");
    await page.goto("/settings/data");
    await expect(title(page)).toHaveText(["One exercise saved", "2 exercises saved"][round] ?? "");
    await page.goto("/free");
  }
});

test("a text that is over begins again", async ({ page }) => {
  await page.goto("/free/text");
  await page.getByLabel("Or paste it here").fill("The whole town was dark.\n\nShe went up.");
  await page.getByRole("button", { name: "Add this text" }).click();
  // Its first line is its name.
  await expect(title(page)).toHaveText("The whole town was dark.");
  await page.getByRole("button", { name: "Press space to start" }).click();
  const all = await type(page);
  await expect(field(page)).toHaveCount(0);
  await page.goto("/free");
  await expect(page.getByText("You’ve finished it.")).toBeVisible();
  await page.getByRole("button", { name: "Press space to start" }).click();
  await expect(text(page)).toHaveText(all);
});

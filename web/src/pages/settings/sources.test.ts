import { readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { licencesOf, SOURCES, typeface } from "./sources";

const FONTS = new URL("../../look/fonts/", import.meta.url);

test("every typeface has a licence that says who made it, and the page shows it", () => {
  const made = SOURCES.find(({ kind }) => kind === "typefaces")?.sources ?? [];
  for (const { title, author, url } of made) {
    expect(title).toMatch(/^\p{Lu}[\p{L}\d ]+$/u);
    expect(author, title).toMatch(/\d{4}/u);
    expect(url === "" || URL.canParse(url), title).toBe(true);
  }
  // The ones of the shop stand in a folder of their own. The rest of a typeface has its licence.
  const fonts = readdirSync(FONTS, { recursive: true, encoding: "utf8" });
  for (const font of fonts.filter((file) => file.endsWith(".woff2"))) {
    const licence = `/${font.replace(/^more\/|-more|\.woff2/gu, "")}-OFL.txt`;
    expect(
      made.some(({ id }) => id.endsWith(licence)),
      font,
    ).toBe(true);
  }
});

test("an author without a page has no link", () => {
  expect(
    typeface("Copyright 2011, The Dots Project Authors (somebody@example.org)\n"),
  ).toMatchObject({
    title: "Dots",
    author: "2011, The Dots Project Authors",
    url: "",
  });
});

test("a reserved name is not part of the author", () => {
  expect(
    typeface(
      "Copyright (c) 2011-2012 The Some Thing Project Authors (https://some.where/thing), with Reserved Font Name Thing.\n",
    ),
  ).toMatchObject({
    title: "Some Thing",
    author: "2011-2012 The Some Thing Project Authors",
    url: "https://some.where/thing",
  });
});

test("a licence written for one country has its own address", () => {
  expect(licencesOf("CC-BY-2.0-FR AND CC-BY-SA-4.0").map(({ url }) => url)).toEqual([
    "https://creativecommons.org/licenses/by/2.0/fr/",
    "https://creativecommons.org/licenses/by-sa/4.0/",
  ]);
});

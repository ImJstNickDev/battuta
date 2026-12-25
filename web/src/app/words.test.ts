/** The rules of DESIGN.md, "Words", that a program can check, on every message. */
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const MESSAGES = new URL("../../messages/", import.meta.url);
const CODE = new URL("../../../content/code/", import.meta.url);

const textsIn = (folder: URL): string[] =>
  readdirSync(folder)
    .filter((name) => !name.endsWith(".licence.json"))
    .map((name) => readFileSync(new URL(name, folder), "utf8"));
const messagesIn = (language: string): Map<string, string> =>
  new Map(
    textsIn(new URL(`${language}/`, MESSAGES)).flatMap((file) =>
      Object.entries<string>(JSON.parse(file)),
    ),
  );

const [italian, english] = [messagesIn("it"), messagesIn("en")];

/** The mark at the end, also of a message with other words for each number. */
const endOf = (text = ""): string => /[.?!:…](?=\}*$)/u.exec(text)?.[0] ?? "";

test("a message ends in the same way in both languages", () => {
  const different = [...italian].filter(([key, text]) => endOf(text) !== endOf(english.get(key)));
  expect(different).toEqual([]);
});

test("the same Italian sentence is the same one in English", () => {
  const said = Map.groupBy(
    [...italian].filter(([, text]) => endOf(text) === "."),
    ([, text]) => text,
  );
  const ways = [...said.values()].map((all) => new Set(all.map(([key]) => english.get(key))));
  expect(ways.filter(({ size }) => size > 1)).toEqual([]);
});

test("English is American, in the code to type too", () => {
  const british =
    /\w*(?:colour|favour|flavour|harbour|neighbour|catalogue|theatre|metres?\b|litres?\b|enrolment|cancelled|traveller|programmes|ladybird|straight away|\b(?:apolog|recogn|summar)is|\bgrey\b)\w*/giu;
  // A kind of the shop is called `colours`, before what is said of it.
  const texts = [...english.values()].map((text) => text.replaceAll("colours {", ""));
  const found = [...texts, ...textsIn(CODE)].flatMap((text) => text.match(british) ?? []);
  expect([...new Set(found)]).toEqual([]);
});

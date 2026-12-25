/**
 * Makes a copy of `content/` with one more language and its keyboard, in the folder that
 * `BATTUTA_CONTENT` names. Nothing in the code knows them: what works for them works for any other.
 *
 * It is English with an `ø` in place of every `w`, which only foreign words and code still have.
 * The `ø` stands where the right little finger rests. As in France, the digits want Shift, and
 * there is a space before a question mark.
 */
import { cpSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { CourseFile, GroupFile, UnitFile } from "../src/learn/course";
import type { Layout, Names } from "../src/learn/types";

const TARGET = process.env["BATTUTA_CONTENT"];
if (!TARGET) throw new Error("BATTUTA_CONTENT says where to write");
const SOURCE = resolve(import.meta.dirname, "../../content");

const own = (text: string) =>
  text
    .replaceAll("w", "ø")
    .replaceAll("W", "Ø")
    .replaceAll(/(?<=[\p{L}\d])\?(?![\w=])/gu, " ?");
const read = (path: string) => readFileSync(join(SOURCE, path), "utf8");
const write = (path: string, value: unknown) =>
  writeFileSync(
    join(TARGET, path),
    typeof value === "string" ? value : `${JSON.stringify(value, undefined, 2)}\n`,
  );

cpSync(SOURCE, TARGET, { recursive: true });
cpSync(join(SOURCE, "languages/en"), join(TARGET, "languages/qaa"), { recursive: true });
for (const path of readdirSync(join(TARGET, "languages/qaa"), {
  recursive: true,
  encoding: "utf8",
}))
  if (/\.(?:tsv|txt)$/u.test(path))
    write(`languages/qaa/${path}`, own(read(`languages/en/${path}`)));

write("languages/qaa/language.json", {
  ...JSON.parse(read("languages/en/language.json")),
  code: "qaa",
  name: { en: "Invented", qaa: "øøø" },
  letters: "abcdefghijklmnopqrstuvwxyzø",
  spaced: "?",
  keyboards: ["qaa"],
  stages: [
    ["home", "asdfghjklø"],
    ["top", "qwertyuiop"],
    ["bottom", "zxcvbnm"],
  ],
});

const file: CourseFile = JSON.parse(read("languages/en/course.json"));
const inEnglish = ({ en = "" }: Names): Names => ({ en });
const idOf = (id: string) => id.replace(/^en\./u, "qaa.");
const unitOf = ({ reason, keys, drill, source, ...unit }: UnitFile): UnitFile => {
  const inRows = !unit.kind.startsWith("marks") && !unit.id.startsWith("en.code");
  const swap = (text: string) => (inRows ? text.replaceAll(";", "ø") : text);
  return {
    ...unit,
    id: idOf(unit.id),
    names: inEnglish(unit.names),
    ...(reason && { reason: inEnglish(reason) }),
    ...(keys && { keys: keys.flatMap((key) => (key === "W" ? ["W", "Ø"] : [swap(key)])) }),
    ...(drill && { drill: drill.map(swap) }),
    ...(source && {
      source: source
        .replace("languages/en/", "languages/qaa/")
        .replace(/(?<=:with:).*/u, (groups) => own(groups)),
    }),
  };
};
const groupOf = (group: GroupFile) => ({
  ...group,
  id: idOf(group.id),
  names: inEnglish(group.names),
  units: group.units.map(unitOf),
});
write("languages/qaa/course.json", {
  ...file,
  language: "qaa",
  places: { ø: "Semicolon", "/": "Slash" },
  sections: file.sections.map(groupOf),
  branches: file.branches.flatMap(({ reason, family, book, units = [], ...branch }) =>
    // Its books would be the English ones, with a letter that this language does not have.
    book
      ? []
      : [
          {
            ...groupOf({ ...branch, units }),
            ...(reason && { reason: inEnglish(reason) }),
            ...(family && { family: { ...family, names: inEnglish(family.names) } }),
          },
        ],
  ),
} satisfies CourseFile);

const american: Layout = JSON.parse(read("layouts/us.json"));
const digits = Object.entries(american.keys).filter(([code]) => code.startsWith("Digit"));
write("layouts/qaa.json", {
  ...american,
  id: "qaa",
  name: { en: "Invented" },
  suggest: ["qaa"],
  shape: "iso",
  keys: {
    ...american.keys,
    ...Object.fromEntries(
      digits.map(([code, [digit = null, sign = null]]) => [code, [sign, digit, null, null]]),
    ),
    Semicolon: ["ø", "Ø", null, null],
    IntlBackslash: [";", ":", null, null],
  },
} satisfies Layout);

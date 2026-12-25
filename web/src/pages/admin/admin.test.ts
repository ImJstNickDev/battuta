import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, test } from "vitest";
import type { AuditRow } from "../../api/generated/AuditRow";
import {
  LANGUAGES,
  loadHideable,
  loadSentences,
  loadSources,
  sentenceKinds,
} from "../../learn/content";
import { codeOf } from "../../learn/sentences";
import { chaptersOf, find, type Line, linesOf } from "./book";
import { cameWith, isOpen } from "./invites";
import { ACTIONS, beginningOf, said, sentenceIn } from "./log";
import { dateOf, dayNamed, dayOf, namesOf, sizeOf } from "./say";

const row = (action: string, subject = ""): AuditRow => ({
  id: 1,
  at: 0,
  actor: "Ada",
  action,
  subject,
});
const names = (count: number) => Array.from({ length: count }, (_, index) => `n${index}`);

describe("the book of sentences", () => {
  let lines: Line[];
  beforeAll(async () => {
    lines = linesOf(await loadHideable("it"), ["proverbs", "absurd"]);
  });

  it("has every sentence once, the kinds in their order and the others after them", () => {
    expect(new Set(lines.map(({ code }) => code)).size).toBe(lines.length);
    const kinds = chaptersOf(lines, lines.length).map(({ kind }) => kind);
    expect(kinds.slice(0, 2)).toEqual(["proverbs", "absurd"]);
    expect(kinds).toEqual(expect.arrayContaining(["early", "exam", "tongue", "names", "office"]));
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  it("finds words in any order, without their accents and capitals", () => {
    const some = linesOf(
      [
        { text: "Il gatto è già sull'albero.", kind: "absurd" },
        { text: "Il cane dorme.", kind: "absurd" },
      ],
      [],
    );
    expect(find(some, " GIA  gatto")).toHaveLength(1);
    expect(find(some, "sull’albero")).toHaveLength(1);
    expect(find(some, "gatto dorme")).toHaveLength(0);
    expect(find(some, "  ")).toHaveLength(2);
  });

  it("cuts after as many sentences as asked, wherever the kind changes", () => {
    const proverbs = lines.filter(({ kind }) => kind === "proverbs").length;
    const chapters = chaptersOf(lines, proverbs + 3);
    expect(chapters.map((chapter) => chapter.lines.length)).toEqual([proverbs, 3]);
  });
});

it("has a source for every fact, and only for sentences that are there", async () => {
  for (const { code } of LANGUAGES) {
    const sources = await loadSources(code);
    const facts = (await loadSentences(code, ["facts"])).map(({ text }) => text);
    expect(facts.filter((text) => !URL.canParse(sources.get(text) ?? ""))).toEqual([]);
    const texts = new Set((await loadSentences(code, sentenceKinds(code))).map(({ text }) => text));
    expect([...sources.keys()].filter((text) => !texts.has(text))).toEqual([]);
  }
});

describe("the log", () => {
  it("knows every action of the server, and no other", () => {
    const source = readFileSync("../server/src/admin/mod.rs", "utf8");
    const list = /ACTIONS: \[&str; \d+\] = \[(.*?)\];/su.exec(source)?.[1] ?? "";
    const actions = [...list.matchAll(/"(\w+)"/gu)].map(([, action]) => action);
    expect(new Set(actions)).toEqual(new Set(Object.keys(ACTIONS)));
  });

  it("says each subject once", () => {
    for (const action of Object.keys(ACTIONS)) {
      const text = said(row(action, "Marta"), "Marta");
      expect(text).toContain("Ada");
      expect(text.split("Marta").length, text).toBeLessThanOrEqual(2);
    }
    expect(said(row("invite_user"), "")).not.toContain(":");
    expect(said(row("made_of_tomorrow", "x"), "x")).toContain("made_of_tomorrow");
  });

  it("speaks of a command as of somebody", () => {
    const text = said({ ...row("backup_made"), actor: "$ battuta backup" }, "it.db");
    expect(text).toBe("Somebody on the server made a backup: it.db");
  });

  it("finds the sentence of a change", () => {
    const code = codeOf("Il cane dorme.");
    expect(sentenceIn(row("sentence_hidden", `it ${code}`))).toEqual(["it", code]);
    expect(sentenceIn(row("contact", "it 12"))).toBeUndefined();
  });
});

test("the log names a letter by its first words", () => {
  expect(beginningOf("Il polpo ha tre cuori.")).toBe("Il polpo ha tre cuori.");
  const letter = `Ciao Marta,\n${"volevo ringraziarti ".repeat(9)}`;
  expect(beginningOf(letter)).toMatch(/^Ciao Marta, volevo .{30,60}…$/u);
});

test("an invite is open until it is revoked, late or used up", () => {
  const invite = { revoked: false, uses: 1, max_uses: 2, expires_at: 10 };
  expect(isOpen(invite, 9)).toBe(true);
  expect(isOpen({ ...invite, max_uses: null, uses: 900 }, 9)).toBe(true);
  expect(isOpen(invite, 10)).toBe(false);
  expect(isOpen({ ...invite, uses: 2 }, 9)).toBe(false);
  expect(isOpen({ ...invite, revoked: true }, 9)).toBe(false);
});

test("an invite names those who came with it, and counts whoever has gone", () => {
  expect(cameWith({ uses: 0, joined: [] })).toBe("Nobody has joined");
  expect(cameWith({ uses: 1, joined: ["Ada"] })).toBe("One person has joined: Ada");
  expect(cameWith({ uses: 2, joined: ["Ada"] })).toBe("2 people have joined. Still here: Ada");
  expect(cameWith({ uses: 1, joined: [] })).toBe("One person has joined");
});

test("days are said as people count them, by midnight and not by hours", () => {
  const now = new Date(2026, 11, 25, 0, 10);
  expect(dayOf(new Date(2026, 11, 24, 23, 50), now)).toBe("yesterday");
  expect(dayNamed("2026-12-25", now)).toBe("today");
  expect(dayNamed("2026-12-20", now)).toBe(dateOf(new Date(2026, 11, 20), now));
  expect(dayNamed("2026-12-20", now)).not.toContain("2026");
  expect(dayNamed("2025-12-25", now)).toContain("2025");
});

test("long lists of names end with a number, and never with one name left out", () => {
  expect(namesOf(names(4), 3)).toContain("n3");
  expect(namesOf(names(5), 3)).toMatch(/n2 and 2 more/u);
});

test("sizes are read in the unit that fits", () => {
  expect(sizeOf(156_000)).toBe("156 kB");
  expect(sizeOf(12_340_000)).toBe("12.3 MB");
});

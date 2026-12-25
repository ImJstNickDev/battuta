/** Only for tests: the sentences of the app, on one of its keyboards. */
import { readdirSync, readFileSync } from "node:fs";
import { pick, type Random } from "../engine/typist";
import { handOn } from "../learn/measure";
import type { Layout } from "../learn/types";

const CONTENT = new URL("../../../content/", import.meta.url);
const SENTENCES = new URL("languages/it/sentences/", CONTENT);

export const layoutNamed = (id: string): Layout =>
  JSON.parse(readFileSync(new URL(`layouts/${id}.json`, CONTENT), "utf8"));

export const italian = handOn(layoutNamed("it-linux"));

const sentences = readdirSync(SENTENCES)
  .filter((name) => /^(?:absurd|everyday|facts|proverbs).*\.tsv$/u.test(name))
  .flatMap((name) => readFileSync(new URL(name, SENTENCES), "utf8").trim().split("\n"))
  .map((line) => line.split("\t")[0] ?? "");

export const someSentences = (random: Random, count: number): string[] =>
  Array.from({ length: count }, () => pick(random, sentences));

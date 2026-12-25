/**
 * Cuts `content/` into the parts that the browser asks for, each in a file of its own.
 *
 * `virtual:content` is the list of them, with what has to be known before anything is loaded:
 * the languages and the keyboards. A new file in `content/` is found by itself.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import type { Plugin } from "vite";
import type { LanguageInfo } from "./src/learn/content";
import type { Names } from "./src/learn/types";
import { infoOf } from "./src/learn/layouts.ts";
import { chaptersOf, lettersOf } from "./src/learn/records.ts";

/** The tests give the app a language that nobody has ever met. */
const CONTENT = resolve(process.env["BATTUTA_CONTENT"] ?? `${import.meta.dirname}/../content`);
const LIST = "virtual:content";
const PART = "virtual:content/";
/** The words of most lessons: the others wait until somebody needs them. */
const COMMON = 1000;

interface Language {
  readonly code: string;
  readonly name: Names;
  /** Words that always have a capital, although the list of words has none. */
  readonly capitals?: readonly string[];
  readonly spaced?: string;
  readonly missing?: LanguageInfo["missing"];
}

const read = (path: string) => readFileSync(resolve(CONTENT, path), "utf8");
const json = (path: string) => JSON.parse(read(path));

const firstColumn = (path: string) =>
  read(path)
    .trimEnd()
    .split("\n")
    .map((line) => line.split("\t", 1)[0] ?? "");

/** The code of each part, by its name. */
function partsIn(): ReadonlyMap<string, () => string> {
  const parts = new Map<string, () => string>();
  const add = (name: string, content: () => unknown) =>
    parts.set(name, () => `export default ${JSON.stringify(content())};`);
  const files = readdirSync(CONTENT, { recursive: true, encoding: "utf8" })
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => /\.(?:json|tsv|txt)$/u.test(path) && !path.endsWith("licence.json"))
    .toSorted();
  for (const path of files) {
    const [folder, code = ""] = path.split("/");
    const name = path.replace(/\.\w+$/u, "");
    if (path.endsWith("/language.json")) continue;
    if (path.endsWith(".json")) {
      add(name, () => json(path));
    } else if (folder === "books") {
      const chapters = () => chaptersOf(read(path));
      // A book knows its chapters by itself: the list that every page has would be too long.
      parts.set(name, () => {
        const { title, author, note } = json(`${path}.licence.json`);
        const list = chapters().map((one, index) => {
          const about = [one.title, one.paragraphs.length, lettersOf(one.paragraphs)];
          const load = `() => import(${JSON.stringify(`${PART}${name}/${index}`)})`;
          return `[${about.map((part) => JSON.stringify(part)).join()}, ${load}]`;
        });
        return `export default {
          title: ${JSON.stringify(title)},
          author: ${JSON.stringify(author)},
          note: ${JSON.stringify(note)},
          chapters: [${list.join()}].map(([title, count, letters, load]) => ({ title, count, letters, load })),
        };`;
      });
      chapters().forEach((_, index) =>
        add(`${name}/${index}`, () => chapters()[index]?.paragraphs.join("\n")),
      );
    } else if (/^languages\/[^/]+\/(?:words|early)\.tsv$/u.test(path)) {
      const words = () => {
        const { capitals = [] }: Language = json(`languages/${code}/language.json`);
        const special = new Set(capitals);
        // The order of the file is the one of the units: here too, frequent words come first.
        const places = new Map(
          firstColumn(`languages/${code}/words.tsv`).map((word, place) => [word, place]),
        );
        const placeOf = (word: string) => places.get(word) ?? places.size;
        const all = firstColumn(path).toSorted((a, b) => placeOf(a) - placeOf(b));
        return all.map((word) =>
          special.has(word) ? word.charAt(0).toUpperCase() + word.slice(1) : word,
        );
      };
      if (basename(name) === "early") add(name, () => words().join("\n"));
      else {
        add(name, () => words().slice(0, COMMON).join("\n"));
        add(`${name}-rare`, () => words().slice(COMMON).join("\n"));
      }
    } else if (path.includes("/sentences/")) {
      // The second column says where a fact was checked: only the administrators read it.
      add(name, () => firstColumn(path).join("\n"));
      if (read(path).includes("\t"))
        add(name.replace("/sentences/", "/sources/"), () => read(path).trimEnd());
    } else {
      add(name, () => read(path).trimEnd());
    }
  }
  return parts;
}

function listOf(names: Iterable<string>): string {
  // A licence can stand there too, for all of them.
  const folders = readdirSync(resolve(CONTENT, "languages")).filter((folder) =>
    existsSync(resolve(CONTENT, "languages", folder, "language.json")),
  );
  const languages = folders.map((folder) => {
    const { code, name, spaced, missing }: Language = json(`languages/${folder}/language.json`);
    return { code, names: name, spaced, missing };
  });
  const all = Array.from(names).filter((name) => !/^books\/.+\/\d+$/u.test(name));
  const layouts = all
    .filter((name) => name.startsWith("layouts/"))
    .map((path) => infoOf(json(`${path}.json`)));
  const loaders = all.map(
    (name) => `${JSON.stringify(name)}: () => import(${JSON.stringify(PART + name)})`,
  );
  return `export const languages = ${JSON.stringify(languages)};
export const layouts = ${JSON.stringify(layouts)};
export const parts = {${loaders.join(",\n")}};`;
}

export function contentParts(): Plugin {
  let parts = partsIn();
  return {
    name: "battuta-content",
    resolveId: (id) => (id === LIST || id.startsWith(PART) ? `\0${id}` : undefined),
    load(id) {
      if (id === `\0${LIST}`) return listOf(parts.keys());
      const part = id.startsWith(`\0${PART}`) && parts.get(id.slice(PART.length + 1));
      return part ? part() : undefined;
    },
    configureServer({ watcher, moduleGraph, ws }) {
      watcher.add(CONTENT);
      watcher.on("all", (_, path) => {
        if (!path.startsWith(CONTENT)) return;
        try {
          parts = partsIn();
        } catch {
          // Of a folder that goes away, or a book not finished, news comes file by file.
          return;
        }
        moduleGraph.invalidateAll();
        ws.send({ type: "full-reload" });
      });
    },
  };
}

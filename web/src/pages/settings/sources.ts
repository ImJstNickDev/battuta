/** Who made what this app is made of. Read from the files next to the things, never written here. */

export type Kind = "words" | "books" | "code" | "keyboards" | "typefaces" | "ours";

export interface Source {
  /** Its file. */
  readonly id: string;
  readonly title: string;
  readonly author: string;
  /** Nothing where only a person is named. */
  readonly url: string;
  readonly licence: string;
  /** What was changed, in English. */
  readonly changes: string;
}

export type Licence = Omit<Source, "id">;

/** In the order of the page. */
const KINDS: readonly (readonly [kind: Kind, folder: RegExp])[] = [
  ["words", /\/languages\//u],
  ["books", /\/books\//u],
  ["code", /\/code\//u],
  ["keyboards", /\/layouts\//u],
  ["ours", /\/content\/licence\.json$/u],
  ["typefaces", /./u],
];

/** `Copyright 2020 The Such Project Authors (https://such)`, and maybe a reserved name after it. */
const COPYRIGHT = /^Copyright (?:\(c\) )?(?<author>[^(\n]*?)\s*\((?<url>https?:\/\/[^\s)]+)?/imu;

/** The licence of a typeface starts with whom it belongs to. */
export function typeface(text: string): Licence {
  const { author = "", url = "" } = COPYRIGHT.exec(text)?.groups ?? {};
  const title = author.replace(/^[\d, -]*(?:The )?/u, "").replace(/ Project Authors$/u, "");
  return { title, author, url, licence: "OFL-1.1", changes: "" };
}

// The files beside the things, so that this page cannot say less than they do.
const files = import.meta.glob<Licence>("../../../../content/**/*licence.json", {
  eager: true,
  import: "default",
});
const typefaces = import.meta.glob<string>("../../look/fonts/**/*-OFL.txt", {
  eager: true,
  import: "default",
  query: "?raw",
});

const all: Source[] = [];
for (const [id, licence] of Object.entries(files)) all.push({ ...licence, id });
for (const [id, text] of Object.entries(typefaces)) all.push({ ...typeface(text), id });
const groups = Map.groupBy(all, ({ id }) => KINDS.find(([, folder]) => folder.test(id))?.[0]);

/** Everything, in the order of the page. */
export const SOURCES = KINDS.flatMap(([kind]) => {
  const sources = groups.get(kind);
  return sources ? [{ kind, sources }] : [];
});

/** Where a licence can be read: `Unicode-DFS-2016 AND MIT` has two. */
export const licencesOf = (licence: string): readonly { name: string; url: string }[] =>
  licence.split(" AND ").map((name) => {
    const [, terms, version, country] = /^CC-([A-Z-]+)-([\d.]+)(?:-([A-Z]{2}))?$/u.exec(name) ?? [];
    const url = terms
      ? `https://creativecommons.org/licenses/${terms.toLowerCase()}/${version}/${country ? `${country.toLowerCase()}/` : ""}`
      : `https://spdx.org/licenses/${name}.html`;
    return { name: name.replaceAll("-", " "), url };
  });

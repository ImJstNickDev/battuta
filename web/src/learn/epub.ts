/**
 * Reads the text of an EPUB book: a ZIP archive with a list of pages in XHTML. What is not prose
 * stays out: notes and their numbers, pictures, contents, cover, page numbers.
 */
import { type OwnText, TextError } from "./own";
import { type Archive, readZip } from "./zip";

/** Only the fonts are scrambled: the text can be read. */
const FONTS_ONLY = new Set([
  "http://www.idpf.org/2008/embedding",
  "http://ns.adobe.com/pdf/enc#RC",
]);

/** Of `epub:type` and `role`, and of the old guide. */
const ASIDE =
  /\b(?:doc-)?(?:foot|end|rear)?notes?\b|noteref|backlink|pagebreak|page-?list|\btoc\b|landmarks|cover|title-?page|copyright|colophon|\bindex\b|\blo[it]\b/u;

/** The last one is the licence of Project Gutenberg, which is not a part of the book. */
const SKIPPED =
  "script, style, svg, math, img, figure, audio, video, object, nav, template, rt, rp, .pg-boilerplate";
const BLOCKS = new Set(
  "address article aside blockquote body br dd div dl dt footer h1 h2 h3 h4 h5 h6 header hr li main ol p pre section table td th tr ul".split(
    " ",
  ),
);

export async function readEpub(bytes: Uint8Array): Promise<OwnText> {
  try {
    return await read(readZip(bytes));
  } catch (error) {
    if (error instanceof TextError) throw error;
    throw new TextError("broken");
  }
}

async function read(archive: Archive): Promise<OwnText> {
  // Word processors use the same kind of archive.
  if (!archive.has("META-INF/container.xml")) throw new TextError("unknown");
  if (await isProtected(archive)) throw new TextError("protected");
  const container = xml(await text(archive, "META-INF/container.xml"));
  const list = container.querySelector("rootfile")?.getAttribute("full-path") ?? "";
  const book = xml(await text(archive, list));
  const said = (name: string) =>
    Array.from(book.getElementsByTagNameNS("*", name), (one) => clean(one.textContent));

  const items = new Map(
    Array.from(book.querySelectorAll("manifest > item"), (item) => [item.id, item]),
  );
  const apart = new Set(
    Array.from(book.querySelectorAll("guide > reference"), (one) =>
      ASIDE.test(one.getAttribute("type") ?? "")
        ? pathOf(list, one.getAttribute("href") ?? "")
        : undefined,
    ),
  );
  const writer = new Writer(said("title")[0] ?? "");
  for (const { idref, linear } of Array.from(book.querySelectorAll("spine > itemref"), (one) => ({
    idref: one.getAttribute("idref") ?? "",
    linear: one.getAttribute("linear"),
  }))) {
    const item = items.get(idref);
    const path = pathOf(list, item?.getAttribute("href") ?? "");
    const isPage = /html/u.test(item?.getAttribute("media-type") ?? "");
    if (!isPage || linear === "no" || apart.has(path)) continue;
    if (item?.getAttribute("properties")?.split(" ").includes("nav")) continue;
    if (archive.locked(path)) throw new TextError("protected");
    writer.add(page(await text(archive, path)));
  }
  return { title: said("title")[0] ?? "", author: said("creator").join(", "), text: writer.end() };
}

async function isProtected(archive: Archive): Promise<boolean> {
  const name = "META-INF/encryption.xml";
  if (!archive.has(name)) return false;
  const list = xml(await text(archive, name));
  return Array.from(
    list.querySelectorAll("EncryptedData > EncryptionMethod"),
    (method) => method.getAttribute("Algorithm") ?? "",
  ).some((algorithm) => !FONTS_ONLY.has(algorithm));
}

const text = async (archive: Archive, name: string): Promise<string> => {
  const bytes = await archive.open(name);
  const wide = bytes[0] === 0xff || bytes[0] === 0xfe;
  return new TextDecoder(wide ? (bytes[0] === 0xff ? "utf-16le" : "utf-16be") : "utf-8").decode(
    bytes,
  );
};

/** Where a link of one file leads, inside the archive. */
const pathOf = (from: string, link: string) =>
  decodeURIComponent(new URL(link, `epub:///${encodeURI(from)}`).pathname.slice(1));

const clean = (words: string | null) => (words ?? "").replaceAll(/\s+/gu, " ").trim();

declare global {
  // Safari and Firefox had it only later.
  var trustedTypes:
    | { createPolicy(name: string, rules: { createHTML(source: string): string }): typeof rules }
    | undefined;
}

/**
 * The server lets only known policies make documents out of text. This one changes nothing: in a
 * document made by a DOMParser no script runs and nothing is downloaded, and only its text is read.
 */
const policy = globalThis.trustedTypes?.createPolicy("battuta-book", {
  createHTML: (source) => source,
});

const parse = (source: string, kind: DOMParserSupportedType) =>
  new DOMParser().parseFromString(policy?.createHTML(source) ?? source, kind);

const isBroken = (tree: Document) => tree.getElementsByTagName("parsererror").length > 0;

function xml(source: string): Document {
  const tree = parse(source, "application/xml");
  if (isBroken(tree)) throw new Error("broken XML");
  return tree;
}

/** Many books are not as strict as they say. */
function page(source: string): Element {
  const strict = parse(source, "application/xhtml+xml");
  const tree = isBroken(strict) ? parse(source, "text/html") : strict;
  return tree.querySelector("body") ?? tree.documentElement;
}

const kindOf = (element: Element) =>
  `${element.getAttribute("epub:type") ?? ""} ${element.getAttribute("role") ?? ""}`;

/** A number, a star or a letter that leads to a note. */
const isNoteMark = (element: Element) =>
  (element.localName === "sup" && element.querySelector("a") !== null) ||
  (element.localName === "a" &&
    (element.querySelector("sup") !== null ||
      element.parentElement?.localName === "sup" ||
      /^[[(]?(?:\d+|\*+|†|‡)[\])]?$/u.test(clean(element.textContent))));

const joined = (titles: readonly string[]) =>
  titles.reduce((all, title) => `${all}${/\p{P}$/u.test(all) ? "" : "."} ${title}`);

/** Whatever it is called: most of it is made of links. */
function isContents(block: Element): boolean {
  const links = Array.from(block.querySelectorAll("a[href]"), (link) => clean(link.textContent));
  return links.length > 3 && links.join("").length > 0.6 * clean(block.textContent).length;
}

/** Puts the pages one after the other: a chapter begins at a title, wherever it stands. */
class Writer {
  readonly #book: string;
  readonly #lines: string[] = [];
  #line = "";
  /** Titles that nothing has followed yet, the larger ones first. */
  #titles: { readonly level: string; readonly title: string }[] = [];

  constructor(book: string) {
    this.#book = book.toLowerCase();
  }

  add(body: Element): void {
    this.#titles = [];
    this.#walk(body);
    this.#break();
  }

  end(): string {
    return this.#lines.join("\n");
  }

  #walk(node: Element): void {
    if (node.matches(SKIPPED) || ASIDE.test(kindOf(node)) || isNoteMark(node)) return;
    const name = node.localName;
    const block = BLOCKS.has(name);
    if (block && isContents(node)) return;
    if (block) this.#break();
    if (/^h[1-3]$/u.test(name)) {
      this.#head(node, name);
      return;
    }
    this.#inside(node);
    if (block) this.#break();
  }

  #inside(node: Element): void {
    for (const child of node.childNodes)
      if (child instanceof Element) this.#walk(child);
      else if (child instanceof Text) this.#line += child.data;
  }

  #break(): void {
    // A line that begins like a title would be taken for one.
    const line = clean(this.#line).replace(/^(?:# )+/u, "");
    this.#line = "";
    if (!line) return;
    if (this.#titles.length > 0)
      this.#lines.push(`# ${joined(this.#titles.map(({ title }) => title))}`);
    this.#titles = [];
    this.#lines.push(line);
  }

  /** "Chapter one", then its name in smaller letters: together they are one title. */
  #head(node: Element, level: string): void {
    const inside = new Writer("");
    inside.#inside(node);
    inside.#break();
    if (inside.#lines.length === 0) return;
    const title = joined(inside.#lines);
    this.#titles = this.#titles.filter((one) => one.level < level);
    if (title.toLowerCase() !== this.#book) this.#titles.push({ level, title });
  }
}

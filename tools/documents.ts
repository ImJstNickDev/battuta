/**
 * Reads every document of the repository and lists the links, the paths, the commands and the names
 * of pages in it that lead nowhere. It never asks the web.
 */
import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const documents = git("ls-files", "--cached", "--others", "--exclude-standard", "*.md")
  .trim()
  .split("\n")
  .filter((path) => existsSync(path));
const scripts = new Set(
  ["package.json", "web/package.json"].flatMap((path) =>
    Object.keys(JSON.parse(readFileSync(path, "utf8")).scripts),
  ),
);
/** What the interface says, in every language. */
const words = new Set(
  globSync("web/messages/*/*.json").flatMap((path) =>
    Object.values(JSON.parse(readFileSync(path, "utf8"))),
  ),
);

const withoutCode = (text: string) => text.replaceAll(/^( *)```[^]*?^\1```/gmu, "");
/** The end of the address of a title, as GitHub makes it. */
const anchorOf = (title: string) =>
  title
    .replaceAll(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .toLowerCase()
    .replaceAll(" ", "-");
const anchorsOf = (path: string) =>
  Array.from(withoutCode(readFileSync(path, "utf8")).matchAll(/^#+ (.*)$/gmu), ([, title = ""]) =>
    anchorOf(title),
  );

const wrong: string[] = [];
for (const document of documents) {
  const all = readFileSync(document, "utf8");
  const text = withoutCode(all);
  for (const [, link = ""] of text.matchAll(/(?:\]\(|(?:src|srcset|href)=")([^)"\s]+)/gu)) {
    if (/^[a-z]+:/u.test(link)) continue;
    const [path = "", anchor] = link.split("#");
    const target = path ? join(dirname(document), path) : document;
    if (!existsSync(target)) wrong.push(`${document}: ${link} is not there`);
    else if (anchor && !anchorsOf(target).includes(decodeURIComponent(anchor)))
      wrong.push(`${document}: ${link} has no such title`);
  }
  // The findings of the research name files of other projects.
  if (document.startsWith("docs/research/")) continue;
  for (const [, path = ""] of text.matchAll(
    /`((?:web|server|content|shared|tools|docs)\/[\w./-]+)`/gu,
  ))
    if (!existsSync(path) && path !== "web/dist") wrong.push(`${document}: ${path} is not there`);
  for (const [, script = ""] of all.matchAll(
    /(?:^|`)pnpm (?:--filter @battuta\/web )?([a-z][\w:]*)/gmu,
  ))
    if (!["install", "exec"].includes(script) && !scripts.has(script))
      wrong.push(`${document}: there is no pnpm ${script}`);
  // The guides for whoever installs name a page, or a button, in bold in the middle of a sentence.
  if (!["docs/install.md", "docs/privacy.md"].includes(document)) continue;
  for (const [, name = ""] of text.matchAll(/(?<=[\w,] )\*\*([^*]+)\*\*/gu))
    for (const part of name.split(", "))
      if (!words.has(part)) wrong.push(`${document}: the app has no “${part}”`);
}
if (wrong.length > 0) {
  console.error(wrong.join("\n"));
  process.exitCode = 1;
}

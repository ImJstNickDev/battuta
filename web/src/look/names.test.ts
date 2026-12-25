import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const SOURCE = new URL("../", import.meta.url);

/** A registered name has its type in the whole document, also for the component that never heard of it. */
test("a name registered by one component means nothing else in another", () => {
  const files = readdirSync(SOURCE, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.(svelte|css)$/u.test(name))
    .map((name) => ({ name, text: readFileSync(new URL(name, SOURCE), "utf8") }));
  const taken = files
    .filter(({ name }) => name.endsWith(".svelte"))
    .flatMap(({ name: owner, text }) =>
      Array.from(text.matchAll(/@property (--[\w-]+)/gu), ([, property = ""]) => ({
        owner,
        property,
      })),
    );
  expect(taken).not.toEqual([]);
  const clashes = taken.flatMap(({ owner, property }) =>
    files
      .filter(({ name, text }) => name !== owner && text.includes(`${property}:`))
      .map(({ name }) => `${property} of ${owner} in ${name}`),
  );
  expect(clashes).toEqual([]);
});

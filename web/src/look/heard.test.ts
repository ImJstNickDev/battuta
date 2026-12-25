import { expect, test } from "vitest";

const pages = import.meta.glob<string>("../**/*.svelte", {
  eager: true,
  query: "?raw",
  import: "default",
});

// Orca in Firefox stays silent for the others, and for a paragraph: docs/accessibility.md.
test("what has to be heard is said by a box that is there before its words", () => {
  const all = Object.entries(pages);
  expect(all.length).toBeGreaterThan(100);
  for (const [name, text] of all) {
    expect(text, name).not.toMatch(/role="(?:alert|status)"/u);
    for (const [, tag] of text.matchAll(/<(\w+)[^<>]*aria-live/gu))
      expect(["div", "section"], name).toContain(tag);
  }
});

import { expect, test } from "vitest";
import { linked } from "./contact";

test("addresses become links, and the marks after them do not", () => {
  expect(linked("Marta, marta@example.org. Or https://example.org/ask?a=1.")).toEqual([
    { text: "Marta, " },
    { text: "marta@example.org", href: "mailto:marta@example.org" },
    { text: ". Or " },
    { text: "https://example.org/ask?a=1", href: "https://example.org/ask?a=1" },
    { text: "." },
  ]);
  expect(linked("javascript:alert(1)")).toEqual([{ text: "javascript:alert(1)" }]);
});

import { expect, it } from "vitest";
import accents from "../../../shared/vectors/accents.json";
import { LAYOUTS, loadLayout } from "./content";
import { fitted, insteadOf, madeOf, plain, spelt, typable } from "./typable";

const letters = "abcdefghijklmnopqrstuvwxyz'èò,";
const words = new Set(["che", "il", "I'm"]);
const as = (more: string, sentence: string) => fitted(sentence, new Set(letters + more), words);

it("gives up the capital and the end of a sentence, and nothing else", () => {
  expect(as("", "Il gatto dorme.")).toBe("il gatto dorme");
  expect(as(".", "Il gatto dorme.")).toBe("il gatto dorme.");
  expect(as("I", "Il gatto dorme!")).toBe("Il gatto dorme");
  // Without a mark, the next sentence would seem to go on with this one.
  expect(as(".", "Che fortuna!")).toBe("che fortuna.");
  expect(as(".!", "Che fortuna!")).toBe("che fortuna!");
  expect(as(".", "L'acqua bolle.")).toBe("l'acqua bolle.");
  // In some languages the mark has a space before it, and that goes with it.
  expect(as("", "Il gatto dorme !")).toBe("il gatto dorme");
  for (const waits of [
    "Che ore sono?",
    "Marco dorme.",
    "I'm here.",
    "Il treno delle 7.",
    "Aspetta...",
  ])
    expect(as("", waits)).toBeUndefined();
});

it("has a key for each sign of a text that comes from another keyboard", async () => {
  const lines = ["Il caffè costa 1 €."];
  expect(insteadOf(lines, await loadLayout("it-windows")).size).toBe(0);
  expect([...insteadOf(lines, await loadLayout("us"))]).toEqual([
    ["è", "e"],
    ["€", "?"],
  ]);
});

it("knows what each keyboard can type", async () => {
  for (const { id } of LAYOUTS) {
    const all = typable(await loadLayout(id));
    for (const character of " aZ0.,;'\"()?!") expect(all).toContain(character);
    expect(all).not.toContain("\n");
    if (id.startsWith("it-") || id === "us") expect(all.has("ò"), id).toBe(id !== "us");
  }
});

it("writes what no key has with the keys that everybody has", () => {
  expect(plain("Ciao 😀. Ti amo ❤️!")).toBe("Ciao. Ti amo!");
  expect(plain("½ litro, 2½ ore")).toBe("1/2 litro, 2 1/2 ore");
  expect(plain("Łódź → Tromsø, œuvre, Straße, 3×4")).toBe("Lódź -> Tromso, oeuvre, Strasse, 3x4");
});

it("writes an accent as an apostrophe where the keyboard has none, as the server does", async () => {
  for (const { language, layout, text, typed } of accents) {
    const keyboard = typable(await loadLayout(layout));
    const written = spelt(text, language, keyboard);
    expect(madeOf(written, keyboard) ? written : null, `${layout}: ${text}`).toBe(typed);
  }
});

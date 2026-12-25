import { expect, it } from "vitest";
import { LAYOUTS, loadLayout } from "./content";
import { fitted, typable } from "./typable";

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
  for (const waits of [
    "Che ore sono?",
    "Marco dorme.",
    "I'm here.",
    "Il treno delle 7.",
    "Aspetta...",
  ])
    expect(as("", waits)).toBeUndefined();
});

it("knows what each keyboard can type", async () => {
  for (const { id } of LAYOUTS) {
    const all = typable(await loadLayout(id));
    for (const character of " aZ0.,;'\"()?!") expect(all).toContain(character);
    expect(all).not.toContain("\n");
    expect(all.has("ò")).toBe(id !== "us" && id !== "uk-windows");
  }
});

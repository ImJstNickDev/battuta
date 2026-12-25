import { describe, expect, it } from "vitest";
import { m } from "../../paraglide/messages";

/** What one star says for so many words, or letters, in a game. */
const said = (kind: "rain" | "echo" | "beat", won: number, locale: "it" | "en") =>
  m.lesson_mark_words_more({ kind, won, all: 40 }, { locale }).replaceAll("\u00a0", " ");

describe("the numbers of a game", () => {
  it("know one from many", () => {
    expect(said("rain", 1, "it")).toBe("1 parola presa su 40");
    expect(said("echo", 0, "it")).toBe("0 parole ricordate su 40");
    expect(said("beat", 1, "it")).toBe("1 lettera a tempo su 40");
    expect(said("beat", 39, "it")).toBe("39 lettere a tempo su 40");
    expect(said("rain", 1, "en")).toBe("1 word taken out of 40");
    expect(said("beat", 1, "en")).toBe("1 letter on time out of 40");
  });
});

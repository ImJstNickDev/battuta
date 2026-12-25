import { afterEach, expect, it, vi } from "vitest";

const regionOf = async (...languages: string[]) => {
  vi.resetModules();
  vi.stubGlobal("navigator", { languages });
  return (await import("./region")).region;
};

afterEach(() => vi.unstubAllGlobals());

it("is the country of who reads, if the pages are in a language of theirs", async () => {
  expect(await regionOf("fr-CA", "en-GB", "en-US")).toBe("en-GB");
  expect(await regionOf("it-IT", "fr")).toBe("en");
});

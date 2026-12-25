import { afterEach, describe, expect, it, vi } from "vitest";
import { daysAgo } from "./days";
import { answerWith, toBytes, toText } from "./passkeys";
import { inShell, isLong, isName, lengthOf } from "./rules";
import { secretIn } from "./secret";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a secret", () => {
  const secret = "HCD65lpKQgg4VYKD-yNcz8bK-gV5jnQ0yX1U8tCanP4";

  it("is found in whatever was copied", () => {
    for (const text of [
      ` ${secret}\n`,
      `https://battuta.example.com/setup#${secret}`,
      `battuta-1  | 2026-12-25T01:53:39Z INFO to create the owner, open https://a.example/setup and paste this token: ${secret}`,
    ])
      expect(secretIn(text)).toBe(secret);
  });

  it("stays as it is when a piece is missing: the server says no", () => {
    expect(secretIn(` ${secret.slice(5)} `)).toBe(secret.slice(5));
  });
});

describe("the rules of the server, said before", () => {
  // The same examples as in names.rs.
  it("lets in the names that the server takes", () => {
    for (const name of [
      "Zoë",
      "  Anna   Maria ",
      "D’Angelo",
      "Дмитрий",
      "हिन्दी",
      "美咲",
      "j.r_r-7",
    ])
      expect(isName(name), name).toBe(true);
    for (const name of ["", " a ", "abcdefghijklmnopqrstuvwxy", "a/b", "<b>", "a@b", "smile😀"])
      expect(isName(name), name).toBe(false);
  });

  it("counts letters, not the way in which they are written", () => {
    expect(lengthOf("e\u0300 un peru\u0300")).toBe(9);
    expect(isLong("e\u0300 un peru\u0300", 10)).toBe(false);
    expect(isLong("aè".repeat(129), 15)).toBe(false);
  });

  it("writes a name so that a terminal reads one word", () => {
    expect([inShell("ada"), inShell("D'Angelo"), inShell("Anna Maria")]).toEqual([
      "ada",
      `"D'Angelo"`,
      `"Anna Maria"`,
    ]);
  });
});

const refuse = (name: string) =>
  vi.stubGlobal("navigator", {
    credentials: { get: () => Promise.reject(new DOMException("no", name)) },
  });

describe("a passkey", () => {
  it("turns bytes into the text of an address and back", () => {
    const bytes = Uint8Array.from([251, 255, 254, 0, 1]);
    expect(toText(bytes.buffer)).toBe("-__-AAE");
    expect(toBytes("-__-AAE")).toEqual(bytes);
  });

  it("says when somebody has changed their mind, and leaves alone what we stopped ourselves", async () => {
    const question = { id: "1", options: { publicKey: { challenge: "AAE" } } };
    refuse("NotAllowedError");
    await expect(answerWith(question)).rejects.toMatchObject({ code: "cancelled" });
    refuse("AbortError");
    await expect(answerWith(question)).rejects.toMatchObject({ name: "AbortError" });
  });
});

it("counts days as people do, not as hours", () => {
  const evening = new Date(2026, 11, 24, 23, 50).getTime();
  const morning = new Date(2026, 11, 25, 0, 10).getTime();
  expect(daysAgo(evening, morning, "en")).toBe("yesterday");
  expect(daysAgo(morning, morning, "en")).toBe("today");
  // A clock that runs a little ahead has not used it tomorrow.
  expect(daysAgo(morning + 90_000_000, morning, "en")).toBe("today");
  expect(daysAgo(new Date(2026, 10, 3).getTime(), morning, "it")).toBe("3 novembre 2026");
});

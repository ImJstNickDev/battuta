import { afterEach, expect, it, vi } from "vitest";
import { getInfo, login, logout, rememberedInfo } from "./client";

const answers = (response: () => Response | Promise<Response>) => {
  const fetch = vi.fn((_path: string, _init: RequestInit) => Promise.resolve(response()));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const wrong = { name: "ada", password: "wrong" };

it("says which code the server gave, and how long to wait", async () => {
  answers(() => Response.json({ error: "too_many_requests", wait: 40 }, { status: 429 }));
  await expect(login(wrong)).rejects.toMatchObject({ code: "too_many_requests", wait: 40 });
});

it("calls offline whatever is not an answer of the server", async () => {
  answers(() => Promise.reject(new TypeError("Failed to fetch")));
  await expect(login(wrong)).rejects.toMatchObject({ code: "offline" });
  answers(() => new Response("<h1>502 Bad Gateway</h1>", { status: 502 }));
  await expect(login(wrong)).rejects.toMatchObject({ code: "offline" });
  answers(() => new Response("<h1>Welcome to the hotel</h1>"));
  await expect(getInfo()).rejects.toMatchObject({ code: "offline" });
});

it("tells what is too long for a proxy from a proxy without its server", async () => {
  answers(() => new Response("<h1>413 Request Entity Too Large</h1>", { status: 413 }));
  await expect(login(wrong)).rejects.toMatchObject({ code: "too_large" });
  answers(() => Response.json({ message: "no route" }, { status: 404 }));
  await expect(login(wrong)).rejects.toMatchObject({ code: "offline" });
});

it("sends JSON even when there is nothing to say, as the server wants", async () => {
  const fetch = answers(() => new Response(null, { status: 204 }));
  expect(await logout()).toBeUndefined();
  expect(fetch.mock.calls[0]?.[1].headers).toEqual({ "content-type": "application/json" });
});

it("remembers the last answer about the server, if the browser can", async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", undefined);
  answers(() => Response.json({ version: "1.0.0" }));
  await getInfo();
  expect(rememberedInfo()).toBeUndefined();

  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  await getInfo();
  expect(rememberedInfo()).toEqual({ version: "1.0.0" });
});

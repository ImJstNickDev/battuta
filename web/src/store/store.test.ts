import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SyncRequest } from "../api/generated/SyncRequest";
import { pack } from "../engine/log";
import type { Run } from "../model";
import { type Status, type Store, forget, openStore } from "./store";
import { Server, USER } from "./stories";

/** The few things of a page that the store looks at. */
const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const server = new Server();
/** Requests that got through, and those of a page that goes away. */
let requests: SyncRequest[] = [];
let farewells: string[] = [];
let network = true;
let full = false;
const opened: Store[] = [];

const run = (id: string, letters = 10): Run => ({
  id,
  at: server.now,
  day: "2026-12-25",
  place: "stop:it.fj.1",
  language: "it",
  layout: "it",
  lines: ["è".repeat(letters)],
  glue: " ",
  manner: "stop",
  score: { version: 1, typed: 5, right: 5, kept: 5, time: 900 },
  grain: 0.1,
});

beforeEach(() => {
  vi.stubGlobal("document", page);
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("fetch", (_: string, { body, keepalive }: { body: string; keepalive: boolean }) => {
    if (keepalive) farewells.push(body);
    if (!network) return Promise.reject(new TypeError("no network"));
    if (full) return Promise.resolve(Response.json({ error: "internal" }, { status: 500 }));
    const request: SyncRequest = JSON.parse(body);
    requests.push(request);
    return Promise.resolve(Response.json(server.answer(request)));
  });
});

afterEach(async () => {
  for (const store of opened.splice(0)) store.close();
  await forget(USER);
  requests = [];
  farewells = [];
  network = true;
  full = false;
  page.visibilityState = "visible";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const refuse = () => {
  throw new DOMException("The operation is insecure.", "SecurityError");
};

async function open(user: number | "guest" = USER) {
  const told: { status: Status; news: boolean }[] = [];
  const store = await openStore(user, (status, news) => told.push({ status, news }));
  opened.push(store);
  return { store, told, last: () => told.at(-1)?.status };
}

it("sends a run by itself, and tells the other tabs", async () => {
  const one = await open();
  const other = await open();
  await one.store.addRun(run("one"));
  await vi.waitFor(() => expect(server.shelf.runs.map(({ row }) => row.id)).toEqual(["one"]));
  await vi.waitFor(() => expect(one.last()).toMatchObject({ online: true, waiting: 0 }));
  await vi.waitFor(() => expect(other.told.some(({ news }) => news)).toBe(true));
  expect((await other.store.read()).runs).toHaveLength(1);
});

it("keeps what it cannot send, and sends it when the network is back", async () => {
  network = false;
  const { store, told, last } = await open();
  await store.addRun(run("two"));
  expect(await store.sync()).toBe(false);
  // It never says that the server answers before it has asked.
  expect(told.filter(({ status }) => status.online)).toEqual([]);
  expect(last()).toMatchObject({ online: false, waiting: 1, lasting: true });
  network = true;
  page.dispatchEvent(new Event("online"));
  await vi.waitFor(() => expect(last()).toMatchObject({ online: true, waiting: 0 }));
});

it("does not say that a server with a full disk has the runs", async () => {
  full = true;
  const { store, last } = await open();
  await store.addRun(run("three"));
  expect(await store.sync()).toBe(false);
  expect(last()).toMatchObject({ online: false, waiting: 1 });
});

it("does not say that the server is there after the network has gone", async () => {
  const { store, told, last } = await open();
  await store.sync();
  network = false;
  page.dispatchEvent(new Event("offline"));
  told.length = 0;
  await store.addRun(run("late"));
  await vi.waitFor(() => expect(last()).toMatchObject({ waiting: 1 }));
  expect(told.filter(({ status }) => status.online)).toEqual([]);
});

it("says goodbye with what fits, and leaves the rest for the next visit", async () => {
  network = false;
  const { store } = await open();
  // Two bytes for each letter: what counts is the size on the wire.
  for (const id of ["three", "four", "five"]) await store.addRun(run(id, 12_000));
  await store.sync();
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  expect(farewells).toHaveLength(1);
  const [farewell = ""] = farewells;
  expect(Buffer.byteLength(farewell)).toBeLessThan(64 * 1024);
  const { runs }: SyncRequest = JSON.parse(farewell);
  expect(runs.map(({ id }) => id)).toEqual(["three", "four"]);
});

it("gives what a guest did to the account they open", async () => {
  const guest = await open("guest");
  await guest.store.addRun(run("six"));
  expect(await guest.store.sync()).toBe(false);
  expect(requests).toEqual([]);
  guest.store.close();
  const { store, last } = await open();
  expect((await store.read()).runs.map(({ id }) => id)).toContain("six");
  await vi.waitFor(() => expect(last()).toMatchObject({ waiting: 0 }));
  expect((await (await open("guest")).store.read()).runs).toEqual([]);
});

it("finds a key log here, or asks the server for it", async () => {
  const strokes = [
    { key: "f", at: 0, hold: 80 },
    { key: "j", at: 120, hold: 70 },
  ];
  const keys = await pack(strokes);
  const { store } = await open();
  await store.addRun({ ...run("seven"), keys });
  expect(await store.strokes("seven")).toEqual(strokes);

  const asked = vi.fn((_path: string) => Promise.resolve(Response.json({ keys })));
  vi.stubGlobal("fetch", asked);
  expect(await store.strokes("elsewhere")).toEqual(strokes);
  expect(asked.mock.calls.map(([path]) => path)).toContain("/api/runs/elsewhere/keys");
  asked.mockImplementation(() => Promise.resolve(Response.json({})));
  expect(await store.strokes("erased")).toEqual([]);
  asked.mockImplementation(() =>
    Promise.resolve(Response.json({ error: "not_found" }, { status: 404 })),
  );
  expect(await store.strokes("only here")).toEqual([]);
});

it("says at once how things are, and when a reset has emptied what the page shows", async () => {
  const { store, told } = await open("guest");
  await vi.waitFor(() => expect(told).toHaveLength(1));
  const at = server.now + 1;
  await store.addRun(run("eight"));
  expect(told.some(({ news }) => news)).toBe(false);
  await store.addEvent({ id: "r", at, day: "2026-12-25", kind: "reset", data: { before: at } });
  await vi.waitFor(() => expect(told.at(-1)?.news).toBe(true));
  expect((await store.read()).runs).toEqual([]);
});

it("works for a visit where the browser refuses everything", async () => {
  vi.spyOn(indexedDB, "open").mockImplementation(refuse);
  vi.stubGlobal("BroadcastChannel", refuse);
  vi.stubGlobal("navigator", { locks: { request: () => Promise.reject(new Error("denied")) } });
  const guest = await open("guest");
  await guest.store.addRun(run("nine"));
  guest.store.close();
  const { store, last } = await open();
  expect((await store.read()).runs.map(({ id }) => id)).toEqual(["nine"]);
  await vi.waitFor(() => expect(last()).toMatchObject({ waiting: 0, lasting: false }));
  expect(server.shelf.runs.map(({ row }) => row.id)).toContain("nine");
  await forget(USER);
});

import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Event } from "../model";
import { type Disk, eraseDisk, openDisk } from "./disk";
import { Ledger } from "./ledger";
import { Server, USER } from "./stories";

const buy = (id: string, at = 1): Event => ({
  id,
  at,
  day: "2026-12-24",
  kind: "buy",
  data: { item: id, price: 1 },
});

const add = (disk: Disk, event: Event) =>
  disk.change((page) => Promise.resolve(page.put("events", event.id, event)));
const events = (disk: Disk) => disk.look((page) => page.all("events"));

let name = "";
afterEach(() => {
  vi.restoreAllMocks();
  return eraseDisk(name);
});

describe("openDisk", () => {
  it("finds again what was written, and nothing of a change that failed", async () => {
    name = "kept";
    const disk = await openDisk(name);
    await add(disk, buy("one"));
    await expect(
      disk.change((page) => {
        page.put("events", "two", buy("two"));
        return Promise.reject(new Error("a mistake of ours"));
      }),
    ).rejects.toThrow("a mistake of ours");
    expect(disk.lasting).toBe(true);
    disk.close();

    const later = await openDisk(name);
    expect(await events(later)).toEqual([buy("one")]);
    later.close();
  });

  it("carries a whole conversation with the server", async () => {
    name = "synced";
    const disk = await openDisk(name);
    const server = new Server();
    const post = (request: Parameters<Server["answer"]>[0]) =>
      Promise.resolve(server.answer(request));
    const one = new Ledger(disk, USER, () => server.now);
    const other = new Ledger(await openDisk("synced-too"), USER, () => server.now);
    await one.addEvent(buy("one"));
    await one.set("theme", "dark");
    await one.sync(post);
    await other.sync(post);
    await other.addEvent({ ...buy("reset", 5), kind: "reset", data: { before: 5 } });
    await other.sync(post);
    expect(await one.sync(post)).toBe(true);
    const facts = await one.read();
    expect(facts.events.map(({ id }) => id)).toEqual(["reset"]);
    expect(facts.settings.get("theme")).toBe("dark");
    expect(await one.waiting()).toEqual([]);
    disk.close();
  });

  it("goes on in the memory, with all it had, once the disk is full", async () => {
    name = "full";
    const disk = await openDisk(name);
    await add(disk, buy("one"));
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("no room left", "QuotaExceededError");
    });
    await Promise.all([add(disk, buy("two")), add(disk, buy("three"))]);
    expect(disk.lasting).toBe(false);
    expect((await events(disk)).map(({ id }) => id)).toEqual(["one", "two", "three"]);
  });

  it("opens again a connection that the browser has cut", async () => {
    name = "cut";
    const databases: IDBDatabase[] = [];
    const open = indexedDB.open.bind(indexedDB);
    vi.spyOn(indexedDB, "open").mockImplementation((...which) => {
      const request = open(...which);
      request.addEventListener("success", () => databases.push(request.result));
      return request;
    });
    const disk = await openDisk(name);
    await add(disk, buy("one"));
    databases[0]?.close();
    await Promise.all([add(disk, buy("two")), add(disk, buy("three"))]);
    expect(disk.lasting).toBe(true);
    expect(await events(disk)).toHaveLength(3);
    disk.close();
  });

  it("does not bring back a disk that another tab has erased", async () => {
    name = "erased";
    const disk = await openDisk(name);
    await eraseDisk(name);
    await add(disk, buy("one"));
    expect(disk.lasting).toBe(false);
    expect((await indexedDB.databases()).map((one) => one.name)).not.toContain(name);
  });

  it("does not take a value that cannot be copied for a full disk", async () => {
    name = "proxy";
    const disk = await openDisk(name);
    const ledger = new Ledger(disk, USER, () => 1);
    const sounds = { keys: true };
    // What `$state` makes of an object.
    await ledger.set("sounds", new Proxy(sounds, {}));
    sounds.keys = false;
    expect((await ledger.read()).settings.get("sounds")).toEqual({ keys: true });
    await expect(
      disk.change((page) => {
        page.put("meta", "wrong", new Proxy(Object(1), {}));
        return Promise.resolve();
      }),
    ).rejects.toThrow(DOMException);
    expect(disk.lasting).toBe(true);
    disk.close();
  });

  it("works where the browser allows no storage at all", async () => {
    name = "none";
    vi.spyOn(indexedDB, "open").mockImplementation(() => {
      throw new DOMException("not here", "SecurityError");
    });
    const disk = await openDisk(name);
    await add(disk, buy("one"));
    expect(disk.lasting).toBe(false);
    // Signing in opens other disks, and comes back to this one for what a guest did.
    disk.close();
    expect(await events(await openDisk(name))).toEqual([buy("one")]);
  });
});

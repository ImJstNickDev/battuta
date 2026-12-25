import { describe, expect, it } from "vitest";
import vectors from "../../../shared/vectors/digest.json";
import { ApiError } from "../api/client";
import type { SyncRequest } from "../api/generated/SyncRequest";
import type { Event, Run } from "../model";
import { digestOf } from "./digest";
import { type Disk, Memory } from "./disk";
import { GUEST, Ledger, handOver } from "./ledger";
import { Fuse, Server, USER } from "./stories";

const DAY = 86_400_000;

function setUp(disk: Disk = new Memory(), drift = 0) {
  const server = new Server();
  const ledger = new Ledger(disk, USER, () => server.now + drift);
  const requests: SyncRequest[] = [];
  const post = (request: SyncRequest) => {
    requests.push(request);
    return Promise.resolve(server.answer(request));
  };
  return { server, disk, ledger, requests, post };
}

const at = Date.UTC(2026, 11, 24, 12);
const fact = { at, day: "2026-12-24" };

const run = (id: string, more: Partial<Run> = {}): Run => ({
  ...fact,
  id,
  place: "stop:it.fj.1",
  language: "it",
  layout: "it",
  lines: ["fj fj"],
  glue: " ",
  manner: "stop",
  score: { version: 1, typed: 5, right: 5, kept: 5, time: 900 },
  grain: 0.1,
  keys: `keys of ${id}`,
  ...more,
});

const buy = (id: string): Event => ({ ...fact, id, kind: "buy", data: { item: id, price: 1 } });

it("works out the same digest as the server", () => {
  expect(digestOf(vectors.runs.map(({ id }) => id))).toBe(vectors.digest);
  for (const { id, mark } of vectors.runs) expect(digestOf([id])).toBe(mark);
});

const own = (id: string) => run(id, { place: "text:t.0.0", lines: ["my secret"] });

describe("Ledger", () => {
  it("sends a long absence in several requests", async () => {
    const { ledger, requests, post, server } = setUp();
    for (let number = 0; number < 450; number++) await ledger.addRun(run(`run-${number}`));
    await ledger.sync(post);
    expect(requests.map(({ runs }) => runs.length)).toEqual([200, 200, 50]);
    expect(server.shelf.runs).toHaveLength(450);
    expect(await ledger.waiting()).toEqual([]);
  });

  it("sends less at once after a failure, for a network too slow for a long request", async () => {
    const { ledger, requests, post, server } = setUp();
    for (let number = 0; number < 300; number++) await ledger.addRun(run(`run-${number}`));
    const slow = (request: SyncRequest) =>
      request.runs.length > 60 ? Promise.reject(new ApiError("offline")) : post(request);
    for (let failure = 0; failure < 2; failure++) {
      await expect(ledger.sync(slow)).rejects.toThrow("offline");
    }
    await ledger.sync(slow);
    expect(requests).toHaveLength(6);
    expect(server.shelf.runs).toHaveLength(300);
  });

  it("keeps a setting that changes while an answer is on its way", async () => {
    const { ledger, post, server } = setUp();
    expect((await ledger.read()).whole).toBe(false);
    expect(await ledger.sync(post)).toBe(true);
    expect((await ledger.read()).whole).toBe(true);
    await ledger.set("theme", "dark");
    const news = await ledger.sync(async (request) => {
      const reply = await post(request);
      if (request.settings[0]?.value === "dark") await ledger.set("theme", "light");
      return reply;
    });
    expect(news).toBe(false);
    await ledger.sync(post);
    expect((await ledger.read()).settings.get("theme")).toBe("light");
    expect(server.shelf.settings.map(({ row }) => row.value)).toEqual(["light"]);
  });

  it("takes the words of a dropped text from its runs too", async () => {
    const { ledger, server, post } = setUp();
    const other = new Ledger(new Memory(), USER, () => server.now, 1);
    await ledger.addEvent({
      ...fact,
      id: "t",
      kind: "text",
      data: { id: "t", title: "Diary", author: "" },
    });
    await ledger.addRun(own("before"));
    await ledger.sync(post);
    await other.sync(post);
    await ledger.addEvent({ ...fact, id: "drop", kind: "drop", data: { id: "t" } });
    // Whoever is typing it on this device, and whoever has not heard yet.
    await ledger.addRun(own("here"));
    await other.addRun(own("there"));
    await ledger.sync(post);
    await other.sync(post);
    await ledger.sync(post);
    for (const one of [ledger, other]) {
      const { runs } = await one.read();
      expect(runs.map(({ lines, score }) => [lines, score.right])).toEqual(
        Array.from({ length: 3 }, () => [[], 5]),
      );
      for (const { id } of runs) expect(await one.keysOf(id)).toBeUndefined();
    }
    expect(JSON.stringify(server.shelf)).not.toMatch(/secret|keys of/u);
  });

  it("carries the body of a text apart from its event, until it is dropped", async () => {
    const { ledger, post, server, disk } = setUp();
    const other = setUp();
    const text: Event = {
      ...fact,
      id: "text",
      kind: "text",
      data: { id: "text", title: "Diario", author: "", body: "packed" },
    };
    await ledger.addEvent(text);
    await ledger.sync(post);
    await other.ledger.sync(post);
    for (const one of [ledger, other.ledger]) {
      expect((await one.read()).events).toEqual([
        { ...text, data: { id: "text", title: "Diario", author: "" } },
      ]);
      expect(await one.keysOf("text")).toBe("packed");
    }

    // The clock of whoever drops it is behind.
    const drop: Event = { ...fact, id: "drop", at: at - DAY, kind: "drop", data: { id: "text" } };
    const dropped = { ...drop, at: at + 1 };
    expect(await other.ledger.addEvent(drop)).toEqual(dropped);
    await other.ledger.sync(post);
    expect(await ledger.sync(post)).toBe(true);
    for (const one of [ledger, other.ledger]) {
      expect((await one.read()).events).toEqual([dropped]);
      expect(await one.keysOf("text")).toBeUndefined();
    }
    expect(server.shelf.events.map(({ row }) => row)).toEqual([dropped]);
    expect(await disk.look((page) => page.ids("outbox"))).toEqual([]);
  });

  it("keeps a dropped text away after a reset too, whatever arrives first", async () => {
    const { ledger, post, server } = setUp();
    const other = new Ledger(new Memory(), USER, () => server.now);
    const data = { id: "t", title: "Diary", author: "" };
    await ledger.addEvent({ ...fact, id: "t", kind: "text", data });
    await ledger.sync(post);
    await other.sync(post);
    await ledger.addEvent({ ...fact, id: "drop", kind: "drop", data: { id: "t" } });
    await ledger.sync(post);
    // Another device has not heard of it: it erases what is old, then names the text again.
    await other.addEvent({ ...fact, id: "reset", kind: "reset", data: { before: at + DAY } });
    await other.addEvent({ ...fact, id: "name", kind: "text", data });
    await other.sync(post);
    await ledger.sync(post);
    for (const one of [ledger, other]) {
      const { events } = await one.read();
      expect(new Set(events.map(({ id }) => id))).toEqual(new Set(["drop", "reset"]));
    }
  });

  it("starts again after a backup that is restored between two pages", async () => {
    const { ledger, post, server } = setUp();
    const fresh = new Ledger(new Memory(), USER, () => server.now);
    server.page = 3;
    await ledger.set("theme", "dark");
    for (const id of ["a", "b", "c", "d", "e", "f"]) await ledger.addRun(run(id));
    await ledger.sync(post);
    const backup = structuredClone(server.shelf);
    // The setting moves behind the page that the other browser is about to read.
    server.now += 1000;
    await ledger.set("theme", "light");
    await ledger.sync(post);
    let pages = 0;
    await fresh.sync((request) => {
      pages += 1;
      if (pages === 2) server.shelf = backup;
      return post(request);
    });
    expect((await fresh.read()).settings.get("theme")).toBe("dark");
  });

  it("dates a new run after the last reset, even when the clock is behind", async () => {
    const { ledger, post, server } = setUp();
    await ledger.addEvent({ ...fact, id: "reset", kind: "reset", data: { before: at } });
    expect(await ledger.addRun(run("late", { at: at - 3 * DAY, day: "2026-12-21" }))).toMatchObject(
      fact,
    );
    await ledger.sync(post);
    expect(server.shelf.runs).toHaveLength(1);
  });

  it("does not let one broken fact stop the others", async () => {
    const { ledger, post, server } = setUp();
    for (let number = 0; number < 300; number++) await ledger.addRun(run(`run-${number}`));
    const strict = (request: SyncRequest) =>
      request.runs.some(({ id }) => id === "run-123")
        ? Promise.reject(new ApiError("bad_request"))
        : post(request);
    await ledger.sync(strict);
    expect(server.shelf.runs).toHaveLength(299);
    expect((await ledger.read()).runs).toHaveLength(300);
    // Whoever signs out has to hear of it.
    expect([await ledger.waiting(), await ledger.unsent()]).toEqual([[], 1]);
    // It does not count as one that the server has, or everything would start again.
    await ledger.sync(post);
    expect(server.shelf.runs).toHaveLength(299);
  });

  it("asks for everything again when the server refuses an erasure", async () => {
    const { ledger, post } = setUp();
    await ledger.addRun(run("one"));
    await ledger.addEvent(buy("two"));
    await ledger.sync(post);
    const before = Date.UTC(2040, 0);
    await ledger.addEvent({ ...fact, id: "reset", kind: "reset", data: { before } });
    expect((await ledger.read()).runs).toEqual([]);
    expect(await ledger.sync(post)).toBe(true);
    const { runs, events } = await ledger.read();
    expect(runs.map(({ id }) => id)).toEqual(["one"]);
    expect(events.map(({ id }) => id)).toEqual(["two"]);
  });

  it("does not wait for ever for what is saved twice", async () => {
    const { ledger, post } = setUp();
    for (const when of ["before", "after"]) {
      await ledger.addRun(run("one"));
      await ledger.addEvent(buy("two"));
      await ledger.sync(post);
      expect(await ledger.waiting(), when).toEqual([]);
    }
    expect((await ledger.read()).runs).toHaveLength(1);
  });

  it("fails without the network, and loses nothing", async () => {
    const { ledger } = setUp();
    await ledger.addRun(run("one"));
    await expect(ledger.sync(() => Promise.reject(new ApiError("offline")))).rejects.toThrow(
      "offline",
    );
    expect(await ledger.waiting()).toEqual(["one"]);
  });
});

async function guestWith(...ids: string[]): Promise<Disk> {
  const disk = new Memory();
  const { ledger } = setUp(disk);
  for (const id of ids) await ledger.addRun(run(id));
  await ledger.addEvent(buy("thing"));
  await ledger.addEvent({ ...fact, id: "erase", kind: "erase", data: { before: at } });
  await ledger.set("layout", "it");
  return disk;
}

describe("what a guest did", () => {
  it("goes to one account, wherever the page is closed in between", async () => {
    // One work more at each turn, until there is one that nothing interrupts.
    for (const written of [false, true]) {
      for (let left = 1, whole = false; !whole; left++) {
        const guest = await guestWith("one", "two");
        const disks = new Map([1, 2].map((user) => [user, new Memory()] as const));
        const diskOf = (user: number) => Promise.resolve(disks.get(user) ?? new Memory());
        const fuse = new Fuse(guest, left, written);
        const moved = handOver(fuse, 1, diskOf).then(() => true);
        whole = await Promise.race([
          moved,
          new Promise<false>((resolve) => setTimeout(resolve, 1, false)),
        ]);
        // Somebody else signs in, then the first one comes back.
        await handOver(guest, 2, diskOf);
        await handOver(guest, 1, diskOf);

        const facts = await Promise.all(
          [1, 2].map((user) => new Ledger(disks.get(user) ?? guest, user, Date.now).read()),
        );
        const ids = facts.map(({ runs, events }) => [...runs, ...events].map(({ id }) => id));
        expect(ids.toSorted((a, b) => a.length - b.length)).toEqual([[], ["one", "two", "thing"]]);
        expect(await guest.look((page) => page.ids("outbox"))).not.toContain("one");
      }
    }
  });

  it("goes whole when there is much of it, and only once", async () => {
    const { ledger, disk, post, server } = setUp();
    const guest = await guestWith(...Array.from({ length: 7 }, (_, number) => `run-${number}`));
    await new Ledger(guest, GUEST, Date.now, 3).tidy();
    expect(await guest.look((page) => page.ids("packs"))).toHaveLength(2);
    // Two tabs at the same moment.
    await Promise.all([1, 2].map(() => handOver(guest, USER, () => Promise.resolve(disk))));
    await ledger.sync(post);
    expect((await ledger.read()).runs).toHaveLength(7);
    expect(server.shelf.runs).toHaveLength(7);
    expect((await new Ledger(guest, GUEST, Date.now).read()).runs).toEqual([]);
  });

  it("takes the texts along with their bodies", async () => {
    const { ledger, disk } = setUp();
    const guest = await guestWith();
    const data = { id: "text", title: "Diario", author: "", body: "packed" };
    await new Ledger(guest, GUEST, Date.now).addEvent({ ...fact, id: "text", kind: "text", data });
    await handOver(guest, USER, () => Promise.resolve(disk));
    expect(await ledger.keysOf("text")).toBe("packed");
    expect(await guest.look((page) => page.ids("keys"))).toEqual([]);
  });

  it("does not change what the account had chosen, nor erase its key logs", async () => {
    const { ledger, disk, post, server } = setUp();
    const other = new Ledger(new Memory(), USER, () => server.now);
    await other.set("layout", "us");
    await other.addRun(run("before"));
    await other.sync(post);

    await handOver(await guestWith("one"), USER, () => Promise.resolve(disk));
    await ledger.sync(post);
    const { settings, runs } = await ledger.read();
    expect(settings.get("layout")).toBe("us");
    expect(runs.map(({ id }) => id).toSorted()).toEqual(["before", "one"]);
    expect(server.shelf.runs.find(({ row }) => row.id === "before")?.row.keys).toBeDefined();
  });
});

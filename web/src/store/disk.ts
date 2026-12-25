/** Where the facts of one person lie: IndexedDB, or the memory when the browser refuses it. */
import type { SettingRecord } from "../api/generated/SettingRecord";
import type { Event, Exam, Run } from "../model";

export interface Tables {
  /** One by one, without their key logs. */
  runs: Run;
  /** Many runs that the server has confirmed, as JSON: a browser reads one long text many times
   * faster than hundreds of rows. */
  packs: string;
  /** The key logs of the runs, and the bodies of the texts: what is large, and seldom read. */
  keys: string;
  events: Event;
  exams: Exam;
  settings: SettingRecord;
  /** Ids and names of what the server has not given back yet. */
  outbox: 1;
  /** Ids and names of what the server does not accept: only this browser has them. */
  refused: 1;
  /** The cursor and the `latest` of the last answer, count and digest of the runs confirmed, the
   * heir of what a guest did, and whether all that the server had has come here once. */
  meta: number;
}

export type Table = keyof Tables;

const TABLES: readonly Table[] = [
  "runs",
  "packs",
  "keys",
  "events",
  "exams",
  "settings",
  "outbox",
  "refused",
  "meta",
];

/** The tables as they are at one moment. While somebody writes, nobody else does. */
export interface Page {
  all<Name extends Table>(table: Name): Promise<Tables[Name][]>;
  ids(table: Table): Promise<string[]>;
  get<Name extends Table>(table: Name, id: string): Promise<Tables[Name] | undefined>;
  put<Name extends Table>(table: Name, id: string, row: Tables[Name]): void;
  drop(table: Table, id: string): void;
}

export interface Disk {
  /** False when everything is gone with the page. */
  readonly lasting: boolean;
  look<Result>(work: (page: Page) => Promise<Result>): Promise<Result>;
  /** All that `work` writes is on the disk when this ends, or nothing of it. */
  change<Result>(work: (page: Page) => Promise<Result>): Promise<Result>;
  close(): void;
}

const answer = <Result>(request: IDBRequest<Result>): Promise<Result> =>
  new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error ?? new Error("no answer")));
  });

class DatabasePage implements Page {
  readonly #transaction: IDBTransaction;

  constructor(transaction: IDBTransaction) {
    this.#transaction = transaction;
  }

  all<Name extends Table>(table: Name): Promise<Tables[Name][]> {
    return answer<Tables[Name][]>(this.#transaction.objectStore(table).getAll());
  }

  async ids(table: Table): Promise<string[]> {
    return (await answer(this.#transaction.objectStore(table).getAllKeys())).map(String);
  }

  get<Name extends Table>(table: Name, id: string): Promise<Tables[Name] | undefined> {
    return answer<Tables[Name] | undefined>(this.#transaction.objectStore(table).get(id));
  }

  // Nobody waits for a single row: when one fails, the whole transaction does.
  put<Name extends Table>(table: Name, id: string, row: Tables[Name]): void {
    this.#transaction.objectStore(table).put(row, id);
  }

  drop(table: Table, id: string): void {
    this.#transaction.objectStore(table).delete(id);
  }
}

class Database implements Disk {
  readonly lasting = true;
  /** Closed for good: a newer version of the app wants the database, or `forget` erases it. */
  dismissed = false;
  readonly #database: IDBDatabase;

  constructor(database: IDBDatabase) {
    this.#database = database;
    database.addEventListener("versionchange", () => {
      this.dismissed = true;
      database.close();
    });
  }

  look<Result>(work: (page: Page) => Promise<Result>): Promise<Result> {
    return this.#run("readonly", work);
  }

  change<Result>(work: (page: Page) => Promise<Result>): Promise<Result> {
    return this.#run("readwrite", work);
  }

  async #run<Result>(
    mode: IDBTransactionMode,
    work: (page: Page) => Promise<Result>,
  ): Promise<Result> {
    // By default browsers say that a transaction is complete before it is on the disk.
    const transaction = this.#database.transaction(TABLES, mode, { durability: "strict" });
    const end = new Promise<void>((resolve, reject) => {
      transaction.addEventListener("complete", () => resolve());
      transaction.addEventListener("abort", () =>
        reject(transaction.error ?? new DOMException("Aborted", "AbortError")),
      );
    });
    // A failure can come while `work` is still running: it is thrown below all the same.
    end.catch(() => undefined);
    let result: Result;
    try {
      result = await work(new DatabasePage(transaction));
    } catch (error) {
      try {
        transaction.abort();
      } catch {
        // It has already ended by itself, and its reason says more than what `work` saw.
        await end;
      }
      throw error;
    }
    await end;
    return result;
  }

  close(): void {
    this.#database.close();
  }
}

/** It never fails halfway, so it has nothing to undo. */
export class Memory implements Disk {
  readonly lasting = false;
  readonly #tables: { readonly [Name in Table]: Map<string, Tables[Name]> } = {
    runs: new Map(),
    packs: new Map(),
    keys: new Map(),
    events: new Map(),
    exams: new Map(),
    settings: new Map(),
    outbox: new Map(),
    refused: new Map(),
    meta: new Map(),
  };
  /** Works one after the other, as the transactions of a database do. */
  #last: Promise<unknown> = Promise.resolve();

  readonly #page: Page = {
    all: (table) => Promise.resolve([...this.#tables[table].values()]),
    ids: (table) => Promise.resolve([...this.#tables[table].keys()]),
    get: (table, id) => Promise.resolve(this.#tables[table].get(id)),
    put: (table, id, row) => void this.#tables[table].set(id, row),
    drop: (table, id) => void this.#tables[table].delete(id),
  };

  /** With all that can still be read on another disk. */
  static async copyOf(disk: Disk): Promise<Memory> {
    const memory = new Memory();
    const copy = async (page: Page, table: Table) => {
      const rowsOf: Map<string, unknown> = memory.#tables[table];
      const [ids, rows] = await Promise.all([page.ids(table), page.all(table)]);
      for (const [index, id] of ids.entries()) {
        const row = rows[index];
        if (row !== undefined) rowsOf.set(id, row);
      }
    };
    await disk.look((page) => Promise.all(TABLES.map((table) => copy(page, table))));
    return memory;
  }

  look<Result>(work: (page: Page) => Promise<Result>): Promise<Result> {
    return this.change(work);
  }

  change<Result>(work: (page: Page) => Promise<Result>): Promise<Result> {
    const result = this.#last.then(() => work(this.#page));
    this.#last = result.catch(() => undefined);
    return result;
  }

  close(): void {
    // Nothing is open.
  }
}

/** What the disk refused, by name: who signs in finds what they did as a guest in this visit. */
const memories = new Map<string, Memory>();

function remember(name: string, memory: Memory): Memory {
  memories.set(name, memory);
  return memory;
}

/** A disk that goes on in the memory once the real one refuses to write, or to be read. */
class Guarded implements Disk {
  readonly #name: string;
  #disk: Database | Memory;
  #rescue: Promise<void> | undefined;

  constructor(name: string, disk: Database) {
    this.#name = name;
    this.#disk = disk;
  }

  get lasting(): boolean {
    return this.#disk.lasting;
  }

  look<Result>(work: (page: Page) => Promise<Result>): Promise<Result> {
    return this.#try((disk) => disk.look(work));
  }

  change<Result>(work: (page: Page) => Promise<Result>): Promise<Result> {
    return this.#try((disk) => disk.change(work));
  }

  async #try<Result>(work: (disk: Disk) => Promise<Result>): Promise<Result> {
    // What is written while the facts are being copied would not be in the copy.
    if (this.#rescue) await this.#rescue;
    const disk = this.#disk;
    try {
      return await work(disk);
    } catch (error) {
      // Only browsers throw these. Our own mistakes must not look like a full disk.
      if (disk instanceof Memory || !(error instanceof DOMException)) throw error;
      if (error.name === "DataCloneError") throw error;
      // Another work may have found out first.
      if (disk === this.#disk) {
        this.#rescue ??= this.#replace(disk).finally(() => {
          this.#rescue = undefined;
        });
      }
      await this.#rescue;
      return work(this.#disk);
    }
  }

  async #replace(disk: Database): Promise<void> {
    try {
      this.#disk = remember(this.#name, await Memory.copyOf(disk));
    } catch {
      // Not even readable: the browser has cut the connection, as Safari does to an app that slept.
      // The facts are still there.
      const again = disk.dismissed ? undefined : await openDatabase(this.#name);
      this.#disk = again ?? remember(this.#name, new Memory());
    }
    disk.close();
  }

  close(): void {
    this.#disk.close();
  }
}

/** Nothing when the browser refuses it, or when it opens but cannot be read. */
async function openDatabase(name: string): Promise<Database | undefined> {
  try {
    const request = indexedDB.open(name, 1);
    request.addEventListener("upgradeneeded", () => {
      for (const table of TABLES) request.result.createObjectStore(table);
    });
    const database = new Database(await answer(request));
    await database.look((page) => page.ids("meta"));
    return database;
  } catch {
    return undefined;
  }
}

export async function openDisk(name: string): Promise<Disk> {
  const memory = memories.get(name);
  if (memory) return memory;
  const database = await openDatabase(name);
  return database ? new Guarded(name, database) : remember(name, new Memory());
}

/** Takes a disk away from this browser. Tabs that still use it go on in the memory. */
export async function eraseDisk(name: string): Promise<void> {
  memories.delete(name);
  try {
    await answer(indexedDB.deleteDatabase(name));
  } catch {
    // A browser that keeps nothing has nothing to erase.
  }
}

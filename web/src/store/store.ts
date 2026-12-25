/** What this browser keeps: facts, settings, and what the server has not confirmed yet. */
import type { Info } from "../api/generated/Info";
import type { Event, Exam, Run, Stroke } from "../model";

export interface Facts {
  /** In the order of their time, without their key logs. */
  readonly runs: readonly Run[];
  readonly events: readonly Event[];
  readonly exams: readonly Exam[];
  /** Settings changed at least once, as they were written. */
  readonly settings: ReadonlyMap<string, unknown>;
}

export interface Store {
  /** Everything at once: the app keeps it in memory. */
  read(): Promise<Facts>;
  addRun(run: Run): Promise<void>;
  addEvent(event: Event): Promise<void>;
  set(key: string, value: unknown): Promise<void>;
  /** The key log of a run, from here or from the server. */
  strokes(run: string): Promise<readonly Stroke[]>;
  /** Sends what is new and takes what is missing. True when something has arrived. */
  sync(): Promise<boolean>;
  close(): void;
}

/** Whose data: a person who signed in, or nobody. What a guest did goes to the account they open. */
export function openStore(user: number | "guest"): Promise<Store> {
  throw new Error(`not written yet: ${user}`);
}

/** The last answer of the server, to start without it. */
export function rememberedInfo(): Info | undefined {
  throw new Error("not written yet");
}

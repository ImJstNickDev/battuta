/**
 * Official tests, between this browser and the server. One that is over waits here until the server
 * has judged it, also when the page is closed: its text has to come back within ten minutes.
 */
import { ApiError, askExam, handInExam } from "../api/client";
import type { ExamPaper } from "../api/generated/ExamPaper";
import type { ExamRecord } from "../api/generated/ExamRecord";
import type { Run } from "../model";
import { app } from "./app.svelte";

const KEY = "battuta-exam";
/** Milliseconds before knocking again at a server that does not answer. */
const AGAIN = 10_000;

export interface Waiting {
  readonly id: string;
  /** When the server no longer takes it, on the clock of this browser: Unix time in milliseconds. */
  readonly until: number;
}

export type Paper = ExamPaper & Waiting;

/** What the server says, or why it says nothing: no network, too late, another test was begun after
    this one, or it is not as it was given. */
export type Judgement = ExamRecord | "away" | "late" | "closed" | "refused";

function remembered(): Waiting | undefined {
  try {
    const waiting: Waiting | null = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return waiting ?? undefined;
  } catch {
    return undefined;
  }
}

class Tests {
  waiting = $state.raw(remembered());
  /** What the server has said of the last one, whenever it did. */
  judged = $state.raw<{ readonly id: string; readonly judgement: Judgement }>();
  #giving: Promise<Judgement> | undefined;
  #again: ReturnType<typeof setTimeout> | undefined;

  /** A new text makes the server forget the one before: that one goes first. */
  async ask(): Promise<Paper> {
    if (this.waiting && (await this.handIn()) === "away") throw new ApiError("offline");
    const { language, layout } = app.settings;
    const asked = Date.now();
    const paper = await askExam({ language, layout, passage: app.rank.next?.passage ?? false });
    return { ...paper, until: asked + paper.valid };
  }

  /** Keeps a test that is over, whatever the network does from now on. */
  keep({ id, until }: Waiting): void {
    this.#remember({ id, until });
  }

  /** Hands in what is waiting, and tries again until it is judged. Asked twice, it goes once. */
  handIn(run?: Run): Promise<Judgement> {
    this.#giving ??= this.#give(run).finally(() => (this.#giving = undefined));
    return this.#giving;
  }

  async #give(typed?: Run): Promise<Judgement> {
    const { waiting } = this;
    if (!waiting) return "late";
    const known = app.runs.find(({ place }) => place === `exam:${waiting.id}`);
    try {
      const run = typed ?? (known && (await app.withKeys(known)));
      // Erased here, or typed by somebody else who has signed out.
      if (!run?.keys) {
        this.#remember(undefined);
        return "refused";
      }
      const record = await handInExam(waiting.id, {
        ...run,
        lines: [...run.lines],
        keys: run.keys,
      });
      // Before the sync: a page that sees a new rank wants to know which test has given it.
      this.#done(waiting.id, record);
      await app.sync();
      return record;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (Date.now() >= waiting.until) return this.#done(waiting.id, "late");
      // Expired before its time: another window has asked for a text.
      if (error.code === "expired") return this.#done(waiting.id, "closed");
      if (["not_found", "inconsistent", "bad_request"].includes(error.code)) {
        return this.#done(waiting.id, "refused");
      }
      clearTimeout(this.#again);
      this.#again = setTimeout(() => void this.handIn(), AGAIN);
      return "away";
    }
  }

  #done(id: string, judgement: Judgement): Judgement {
    this.judged = { id, judgement };
    this.#remember(undefined);
    return judgement;
  }

  #remember(waiting: Waiting | undefined): void {
    this.waiting = waiting;
    try {
      if (waiting) localStorage.setItem(KEY, JSON.stringify(waiting));
      else localStorage.removeItem(KEY);
    } catch {
      // Without storage it waits only as long as this page is open.
    }
  }
}

export const tests = new Tests();

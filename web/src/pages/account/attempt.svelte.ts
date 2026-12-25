import { ApiError, type Problem } from "../../api/client";
import { m } from "../../paraglide/messages";
import { PasskeyError, type Refusal } from "./passkeys";

type Trouble = Problem | Refusal;
type Words = Partial<Record<Trouble, () => string>>;

const WORDS: Words = {
  offline: m.account_error_offline,
  suspended: m.account_error_suspended,
  expired: m.account_error_expired,
  // The server hears only the pages of its own address.
  forbidden: m.account_error_elsewhere,
  unauthorized: m.account_error_unauthorized,
};

/** One request at a time, and what went wrong with the last one. */
export class Attempt {
  busy = $state(false);
  code = $state<Trouble>();
  /** Seconds before the server listens again: at the beginning, and now. */
  #wait = $state(0);
  #left = $state(0);
  readonly #words: Words;

  constructor(words: Words = {}) {
    this.#words = { ...WORDS, ...words };
  }

  /** Pressing again would do nothing. */
  readonly held = $derived(this.busy || this.#left > 0);
  /** For who listens: it does not count the seconds aloud. */
  readonly said = $derived(this.#say(this.#wait));
  readonly shown = $derived(this.#say(this.#left));

  #say(count: number): string {
    if (!this.code) return "";
    if (this.code === "too_many_requests") return m.account_error_wait({ count });
    return (this.#words[this.code] ?? m.account_error_internal)();
  }

  /** True when all of it went well. */
  async run(work: () => Promise<unknown>): Promise<boolean> {
    if (this.held) return false;
    this.busy = true;
    this.code = undefined;
    try {
      await work();
      return true;
    } catch (error) {
      const known = error instanceof ApiError || error instanceof PasskeyError;
      if (!known) console.error(error);
      this.code = known ? error.code : "internal";
      if (error instanceof ApiError && error.wait) this.#count(error.wait);
      return false;
    } finally {
      this.busy = false;
    }
  }

  /** What was wrong is being written again. */
  forget(): void {
    if (this.#left === 0) this.code = undefined;
  }

  #count(seconds: number): void {
    const end = performance.now() + seconds * 1000;
    this.#wait = seconds;
    this.#left = seconds;
    const timer = setInterval(() => {
      this.#left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      if (this.#left > 0) return;
      clearInterval(timer);
      this.code = undefined;
    }, 1000);
  }
}

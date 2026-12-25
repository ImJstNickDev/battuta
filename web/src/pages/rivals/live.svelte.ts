import { openRace } from "../../api/client";
import type { RaceSend } from "../../api/generated/RaceSend";
import type { RaceTell } from "../../api/generated/RaceTell";
import type { RunRecord } from "../../api/generated/RunRecord";
import { type Race, told } from "./race";

/** Milliseconds between two messages about where the ball is: the eyes of the others ask no more. */
const OFTEN = 200;
/** Milliseconds before trying again, longer each time. */
const PATIENCE = [500, 1000, 2000, 4000];

/** Browsers do not say why a WebSocket was refused: the server closes it with one of these. */
export type Refusal = "old" | "out" | "gone" | "full" | "elsewhere" | "slow" | "guessed";
const REFUSALS: Readonly<Record<number, Refusal>> = {
  4000: "old",
  4001: "out",
  4004: "gone",
  4009: "full",
  4010: "elsewhere",
  4029: "slow",
  4030: "guessed",
};

/** The line to a live race. When it breaks it is made again, and says what was not heard. */
export class Live {
  race = $state.raw<Race>();
  /** The network is gone, for now. */
  lost = $state(false);
  /** The server does not want us, and says why. */
  refused = $state<Refusal>();

  readonly #code: string;
  #socket: WebSocket | undefined;
  #tries = 0;
  #again: ReturnType<typeof setTimeout> | undefined;
  #left = false;

  /** How far we are, and the last thing that was said about it. */
  #at = 0;
  #said = 0;
  #pause: ReturnType<typeof setTimeout> | undefined;
  /** What we have typed, until the server says that it has it. */
  #run: RunRecord | undefined;

  constructor(code: string) {
    this.#code = code;
    this.#open();
  }

  start(): void {
    this.#send({ type: "start" });
  }

  move(at: number): void {
    this.#at = at;
    this.#pause ??= setTimeout(() => {
      this.#pause = undefined;
      this.#tell();
    }, OFTEN);
  }

  done(run: RunRecord): void {
    this.#run = run;
    this.#send({ type: "done", run });
  }

  leave(): void {
    this.#left = true;
    clearTimeout(this.#again);
    clearTimeout(this.#pause);
    this.#socket?.close();
  }

  #open(): void {
    const socket = openRace(this.#code);
    this.#socket = socket;
    socket.addEventListener("message", ({ data }: MessageEvent<string>) => {
      this.#tries = 0;
      this.lost = false;
      const tell: RaceTell = JSON.parse(data);
      this.#hear(tell);
    });
    socket.addEventListener("close", ({ code }) => this.#closed(code));
  }

  #hear(tell: RaceTell): void {
    const before = this.race;
    this.race = told(before, tell, performance.now());
    if (tell.type === "count") [this.#at, this.#said, this.#run] = [0, 0, undefined];
    if (tell.type === "done" && tell.runner.id === before?.me) this.#run = undefined;
    // After a break: where we are, and what we have typed.
    if (tell.type === "room") {
      this.#tell();
      if (this.#run) this.#send({ type: "done", run: this.#run });
    }
  }

  #closed(code: number): void {
    if (this.#left) return;
    this.refused = REFUSALS[code];
    if (this.refused) return;
    this.lost = true;
    const wait = PATIENCE[Math.min(this.#tries, PATIENCE.length - 1)];
    this.#tries += 1;
    this.#again = setTimeout(() => this.#open(), wait);
  }

  #tell(): void {
    if (this.#at === this.#said || this.race?.state !== "running") return;
    if (this.#send({ type: "move", at: this.#at })) this.#said = this.#at;
  }

  #send(message: RaceSend): boolean {
    if (this.#socket?.readyState !== WebSocket.OPEN) return false;
    this.#socket.send(JSON.stringify(message));
    return true;
  }
}

/**
 * The page that comes next, made while somebody is still looking at the path or at their stars: the
 * first letter has to be there as soon as they press the space bar.
 */
import type { Component } from "svelte";
import { idle } from "../../app/idle";
import { app } from "../../state/app.svelte";
import { facts } from "./prepare";
import { type Task, taskAt } from "./task";
import Typing, { type TypingProps } from "./Typing.svelte";

export interface Ready {
  readonly task: Task;
  readonly Page: Component<TypingProps>;
}

/** The page of each game comes only with it. */
const GAMES = {
  rain: () => import("./Rain.svelte"),
  echo: () => import("./Echo.svelte"),
  beat: () => import("./Beat.svelte"),
};

let last:
  | {
      readonly place: string;
      readonly facts: readonly unknown[];
      readonly ready: Promise<Ready | undefined>;
    }
  | undefined;

async function make(place: string): Promise<Ready | undefined> {
  const task = await taskAt(place);
  if (!task) return undefined;
  return { task, Page: task.game === "text" ? Typing : (await GAMES[task.game]()).default };
}

/** Nothing when there is nothing to type at that place. */
export function readyAt(place: string): Promise<Ready | undefined> {
  const now = facts();
  if (last?.place === place && last.facts.every((fact, index) => fact === now[index]))
    return last.ready;
  const ready = make(place);
  last = { place, facts: now, ready };
  // What could not be downloaded is asked for again.
  ready.catch(() => {
    if (last?.ready === ready) last = undefined;
  });
  return ready;
}

/** The slow pairs first: a text does not wait long for them. */
export async function makeAhead(place: string): Promise<void> {
  await idle();
  if (app.runs.length > 0) await (await import("../../state/numbers")).slowNow();
  await idle();
  await readyAt(place);
}

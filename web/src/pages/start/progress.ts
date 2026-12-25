/** What the first visit has reached, for whoever closes the page and comes back. */
import { isLook } from "../../learn/look";
import type { Event, Run } from "../../model";

/** The four questions. What comes between two of them starts again. */
export const PLACES = ["language", "keyboard", "how", "ready"] as const;
export type Place = (typeof PLACES)[number];

export interface Progress {
  readonly place: Place;
  /** The path begins after the letters. */
  readonly skip: boolean;
}

/** Two people at one computer have two keyboards to say, and maybe two languages. */
const keyOf = (who: string) => `battuta:start:${who}`;
const LATER = "battuta:later";

/** `begun`: somebody on the path comes back to say how they type. The rest is known already. */
export function kept(who: string, begun: boolean): Progress {
  const [name, skip] = (localStorage.getItem(keyOf(who)) ?? "").split(" ");
  const first = begun ? "how" : "language";
  return { place: PLACES.find((place) => place === name) ?? first, skip: skip === "skip" };
}

export const keep = (who: string, { place, skip }: Progress): void =>
  localStorage.setItem(keyOf(who), skip ? `${place} skip` : place);

export const forget = (who: string): void => localStorage.removeItem(keyOf(who));

/** The answers of the guest go on with the account that they open, and never with the next guest. */
export function passOn(who: string, theirs: boolean): void {
  const reached = localStorage.getItem(keyOf("guest"));
  if (reached === null) return;
  forget("guest");
  if (theirs) localStorage.setItem(keyOf(who), reached);
}

/** Whoever has no keyboard here looks around, until this tab is closed. */
export const lookAround = (): void => sessionStorage.setItem(LATER, "1");

/** Somebody has typed here, or has said where the path begins. The lines of the first visit are not
 * enough: whoever closes the page after one of them has not begun yet. */
export const hasBegun = (
  runs: readonly Pick<Run, "place">[],
  events: readonly Pick<Event, "kind">[],
): boolean =>
  runs.some(({ place }) => !isLook(place)) || events.some(({ kind }) => kind === "start");

export const isNew = (runs: readonly Run[], events: readonly Event[]): boolean =>
  !hasBegun(runs, events) && sessionStorage.getItem(LATER) === null;

/** A phone or a tablet, as far as a page can know: a keyboard may still be there. */
export const touchOnly = (): boolean =>
  !matchMedia("(any-pointer: fine), (any-hover: hover)").matches;

/** What a keyboard can type, with which keys, and with which fingers. */
import type { Layout } from "./types";

/** From the left little finger, 0, to the right one, 9. The thumbs are 4 and 5. */
export type Finger = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** One press of the keyboard: a key, and what is held down with it. */
export interface Chord {
  /** `KeyboardEvent.code`. */
  readonly code: string;
  readonly shift: boolean;
  readonly altGr: boolean;
}

/** The presses that give a character: two with a dead key, none if this keyboard cannot type it. */
export function chordsFor(layout: Layout, character: string): readonly Chord[] {
  throw new Error(`not written yet: ${layout.id} ${character}`);
}

export function canType(layout: Layout, text: string): boolean {
  throw new Error(`not written yet: ${layout.id} ${text}`);
}

export function fingerOf(code: string): Finger {
  throw new Error(`not written yet: ${code}`);
}

/** The keyboard of this browser, if it says it, or a guess from its language and system. */
export function guessLayout(): Promise<string> {
  throw new Error("not written yet");
}

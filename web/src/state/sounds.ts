/**
 * What makes a sound, as the person chose. Pages call it always: with everything off, which is
 * how the app begins, nothing is even downloaded. A sound never says more than the screen does,
 * and never stops anything: whoever cannot have it types in silence.
 */
import type { End } from "../look/sounds/player";
import type { Settings } from "../model";
import { app } from "./app.svelte";

type Player = typeof import("../look/sounds/player");

export type Heard = keyof Settings["sounds"];

let player: Player | undefined;

/** Nothing without a network, before the sounds were ever here, or where Web Audio is switched off. */
async function load(): Promise<Player | undefined> {
  if (!("AudioContext" in globalThis)) return undefined;
  player ??= await import("../look/sounds/player").catch(() => undefined);
  player?.setVolume(app.settings.volume);
  return player;
}

/** Call it when a text to type opens: nothing has to be made while somebody types. */
export async function prepareSounds(): Promise<void> {
  const { sounds, voice } = app.settings;
  if (!sounds.keys && !sounds.mistake && !sounds.end) return;
  await (await load())?.prepare({ ...sounds, keys: sounds.keys ? voice : undefined });
}

/**
 * A key goes down: `onpress: (did, key, ends) => soundKey(key, did === "wrong" || did === "held", ends)`
 * in a session. `ends`: with it, a line is over.
 */
export function soundKey(character: string, wrong = false, ends = false): void {
  const { sounds, voice } = app.settings;
  if (wrong && sounds.mistake) player?.playMistake();
  else if (sounds.keys) player?.playKey(voice, character, ends);
}

let pages = 0;

/** A stop is over, or an official test, or a race. */
export async function soundEnd(end: End): Promise<void> {
  if (!app.settings.sounds.end) return;
  const page = pages;
  const ready = await load();
  if (page === pages) ready?.playEnd(end);
}

/** Its page is over: whoever goes on does not take the sound along. */
export function soundOver(): void {
  pages += 1;
  player?.stopEnd();
}

/** How a voice of the shop sounds, whatever is on: somebody asked. */
export async function soundSample(voice: string): Promise<void> {
  await (await load())?.playSample(voice);
}

/** A key goes down in the shop, with a voice that may not be the one of the settings. */
export async function soundTrial(voice: string, character: string, ends: boolean): Promise<void> {
  (await load())?.playKey(voice, character, ends);
}

/** What somebody has just switched on. */
export async function soundTry(what: Heard): Promise<void> {
  if (what === "keys") return soundSample(app.settings.voice);
  const ready = await load();
  if (what === "end") ready?.playEnd({ stars: 3 });
  else ready?.playMistake(true);
}

/** The raw key log: small to keep, small to send. docs/architecture.md has its format. */
import type { Stroke } from "../model";

/** Tenths of a millisecond, whole numbers: sums of them are exact. */
const ticks = (milliseconds: number) => Math.round(milliseconds * 10);

async function through(
  bytes: string | Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
): Promise<ArrayBuffer> {
  return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
}

/** Any text, as raw deflate in Base64. */
export async function deflated(text: string): Promise<string> {
  const packed = await through(text, new CompressionStream("deflate-raw"));
  let binary = "";
  for (const byte of new Uint8Array(packed)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The text again. Fails when it is broken. */
export async function inflated(base64: string): Promise<string> {
  const packed = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  return new TextDecoder().decode(await through(packed, new DecompressionStream("deflate-raw")));
}

/** One column after the other: what looks alike stays together, and takes less room. */
export const columnsOf = (strokes: readonly Stroke[]) => ({
  k: strokes.map(({ key }) => key),
  t: strokes.map(({ at }, index) => (ticks(at) - ticks(strokes[index - 1]?.at ?? 0)) / 10),
  h: strokes.map(({ hold }) => ticks(hold) / 10),
});

/** Packs the strokes: JSON with times as differences, raw deflate, Base64. */
export const pack = (strokes: readonly Stroke[]): Promise<string> =>
  deflated(JSON.stringify(columnsOf(strokes)));

/** The strokes of a packed key log. Fails when it is broken. */
export async function unpack(keys: string): Promise<Stroke[]> {
  const log: { k: string[]; t: number[]; h: number[] } = JSON.parse(await inflated(keys));
  let at = 0;
  return log.k.map((key, index) => {
    at += ticks(log.t[index] ?? 0);
    return { key, at: at / 10, hold: ticks(log.h[index] ?? 0) / 10 };
  });
}

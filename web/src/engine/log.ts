/** The raw key log: small to keep, small to send. docs/architecture.md has its format. */
import type { Stroke } from "../model";

/** Tenths of a millisecond, whole numbers: sums of them are exact. */
const ticks = (milliseconds: number) => Math.round(milliseconds * 10);

async function through(
  bytes: BlobPart,
  stream: CompressionStream | DecompressionStream,
): Promise<ArrayBuffer> {
  return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
}

/** Packs the strokes: JSON with times as differences, raw deflate, Base64. */
export async function pack(strokes: readonly Stroke[]): Promise<string> {
  // One column after the other: what looks alike stays together, and takes less room.
  const log = {
    k: strokes.map(({ key }) => key),
    t: strokes.map(({ at }, index) => (ticks(at) - ticks(strokes[index - 1]?.at ?? 0)) / 10),
    h: strokes.map(({ hold }) => ticks(hold) / 10),
  };
  const packed = await through(JSON.stringify(log), new CompressionStream("deflate-raw"));
  let binary = "";
  for (const byte of new Uint8Array(packed)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The strokes of a packed key log. Fails when it is broken. */
export async function unpack(keys: string): Promise<Stroke[]> {
  const packed = Uint8Array.from(atob(keys), (character) => character.charCodeAt(0));
  const json = await through(packed, new DecompressionStream("deflate-raw"));
  const log: { k: string[]; t: number[]; h: number[] } = JSON.parse(new TextDecoder().decode(json));
  let at = 0;
  return log.k.map((key, index) => {
    at += ticks(log.t[index] ?? 0);
    return { key, at: at / 10, hold: ticks(log.h[index] ?? 0) / 10 };
  });
}

/** The raw key log: small to keep, small to send. docs/architecture.md has its format. */
import type { Stroke } from "../model";

/** Packs the strokes: JSON with times as differences, raw deflate, Base64. */
export function pack(strokes: readonly Stroke[]): Promise<string> {
  throw new Error(`not written yet: ${strokes.length}`);
}

export function unpack(keys: string): Promise<Stroke[]> {
  throw new Error(`not written yet: ${keys.length}`);
}

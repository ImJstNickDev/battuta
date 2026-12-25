/** Opens the files of a ZIP archive, one at a time. Only what EPUB allows: stored, or deflated. */
import { TextError } from "./own";

const [LOCAL, CENTRAL, END] = [0x04034b50, 0x02014b50, 0x06054b50];
/** Bytes of all the files that are opened, once they are open: a small archive can hide huge ones. */
const MOST = 32 << 20;

export interface Archive {
  has(name: string): boolean;
  /** Encrypted by the archive itself. */
  locked(name: string): boolean;
  /** Fails when the file is missing or broken. */
  open(name: string): Promise<Uint8Array>;
}

export function readZip(bytes: Uint8Array): Archive {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = new Map<string, { flags: number; method: number; size: number; at: number }>();
  const decoder = new TextDecoder();

  let end = bytes.length - 22;
  // The end of the archive comes last, before a comment that nobody writes.
  while (end >= 0 && view.getUint32(end, true) !== END) end--;
  if (end < 0) throw new Error("no archive");
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (view.getUint32(at, true) !== CENTRAL) throw new Error("broken archive");
    const name = view.getUint16(at + 28, true);
    entries.set(decoder.decode(bytes.subarray(at + 46, at + 46 + name)), {
      flags: view.getUint16(at + 8, true),
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      at: view.getUint32(at + 42, true),
    });
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }

  let room = MOST;
  return {
    has: (name) => entries.has(name),
    locked: (name) => ((entries.get(name)?.flags ?? 0) & 1) === 1,
    async open(name) {
      const entry = entries.get(name);
      if (!entry || view.getUint32(entry.at, true) !== LOCAL) throw new Error(`no ${name}`);
      // Its name and its extra part are written again here, and may be longer than in the list.
      const start =
        entry.at + 30 + view.getUint16(entry.at + 26, true) + view.getUint16(entry.at + 28, true);
      const packed = bytes.slice(start, start + entry.size);
      if (entry.method !== 0 && entry.method !== 8)
        throw new Error(`unknown compression ${entry.method}`);
      const whole = entry.method === 0 ? packed : await inflate(packed, room);
      room -= whole.length;
      if (room < 0) throw new TextError("large");
      return whole;
    },
  };
}

/** Raw deflate, opened up to a number of bytes. */
export async function inflate(packed: Uint8Array<ArrayBuffer>, most: number): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = new Blob([packed])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length;
    if (size > most) {
      await reader.cancel();
      throw new TextError("large");
    }
    parts.push(part.value);
  }
  const whole = new Uint8Array(size);
  let filled = 0;
  for (const part of parts) {
    whole.set(part, filled);
    filled += part.length;
  }
  return whole;
}

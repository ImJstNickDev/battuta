/** One number for a set of ids, in any order. The server works out the same one. */

/** FNV-1a, then the final mix of MurmurHash3: ids that look alike must not cancel each other out. */
function mix(id: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return hash ^ (hash >>> 16);
}

export function digestOf(ids: readonly string[]): number {
  let sum = 0;
  for (const id of ids) sum = (sum + mix(id)) | 0;
  return sum >>> 0;
}

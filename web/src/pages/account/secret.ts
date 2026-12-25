/** The secret of a link: it arrives after `#`, and nobody should read it in the address. */

/** Out of whatever was pasted: the code alone, the whole address, or the line of the log. */
export const secretIn = (text: string): string => text.match(/[\w-]{43}/gu)?.at(-1) ?? text.trim();

/**
 * Takes it out of the address. The history of this tab remembers it, so that reading the page
 * again does not lose it; `go` with `instead` forgets it.
 */
export function takeSecret(): string {
  const state: { secret?: string } | null = history.state;
  const secret = location.hash ? secretIn(location.hash.slice(1)) : (state?.secret ?? "");
  if (location.hash) history.replaceState({ ...state, secret }, "", location.pathname);
  return secret;
}

/** What a page finds again when it is read again in another language. Never a password. */
export interface Typed {
  readonly here?: number;
  readonly token?: string;
  readonly name?: string;
}

export const typedBefore = (): Typed => history.state?.typed ?? {};

export const remember = (typed: Typed): void =>
  history.replaceState({ ...history.state, typed }, "");

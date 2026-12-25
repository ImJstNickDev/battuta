/** What the server wants, said before it says no: server/src/accounts/{names,passwords}.rs. */

export const NAME = { shortest: 2, longest: 24 } as const;

/** Accented letters count once, however the keyboard puts them together. */
export const lengthOf = (text: string): number => Array.from(text.normalize("NFC")).length;

/** Almost everything that the server refuses: what is left is rare enough to hear it from there. */
export function isName(text: string): boolean {
  const name = text.trim().replaceAll(/ +/gu, " ");
  const { shortest, longest } = NAME;
  const length = lengthOf(name);
  return length >= shortest && length <= longest && /^[\p{L}\p{M}\p{Nd} \-_.'‘’ʼ]+$/u.test(name);
}

/** The server also knows the passwords that everybody uses, and refuses more than 256 letters. */
export const isLong = (password: string, shortest: number): boolean => {
  const length = lengthOf(password);
  return length >= shortest && length <= 256;
};

/** For a command to paste: a name can have spaces and an apostrophe, never a quote. */
export const inShell = (name: string): string => (/^[\w.-]+$/u.test(name) ? name : `"${name}"`);

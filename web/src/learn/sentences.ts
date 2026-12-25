/** Sentences are known by a code made from their text, whatever their place in a file. */
import { hash } from "./random";

const codes = new Map<string, string>();

/** Eight characters, the same in every browser and on the server. */
export function codeOf(sentence: string): string {
  let code = codes.get(sentence);
  if (!code) {
    code = hash(sentence).toString(16).padStart(8, "0");
    codes.set(sentence, code);
  }
  return code;
}

/** Where a sentence ends: a mark, perhaps a closing quote, then a space before a new beginning. */
const END = /[.!?]["')]*(?= +["'(]*[\p{Lu}\d])/gu;
/** "Mr. Holmes", "J. Watson": this full stop ends nothing. */
export const SHORT = /(?:^|[\s("'])\p{Lu}\p{L}{0,2}\.$/u;

/** Cuts a paragraph after its sentences. Joined again with a space, it is the same as before. */
export function sentencesIn(paragraph: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  for (const match of paragraph.matchAll(END)) {
    const end = match.index + match[0].length;
    const sentence = paragraph.slice(start, end);
    if (SHORT.test(sentence)) continue;
    sentences.push(sentence);
    start = end + 1;
  }
  if (start < paragraph.length) sentences.push(paragraph.slice(start));
  return sentences;
}

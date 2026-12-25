/** Only for tests: people who type, and who make mistakes. The same seed gives the same people. */
import { ERASE, ERASE_WORD, type Stroke } from "../model";
import { characters } from "./typing";

export type Random = () => number;

/** From 0 to 1, by the generator called Mulberry32. */
export function randomFrom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export const below = (random: Random, limit: number) => Math.floor(random() * limit);

export function pick<T>(random: Random, from: readonly T[]): T {
  const one = from[below(random, from.length)];
  if (one === undefined) throw new Error("nothing to pick from");
  return one;
}

/** Common, short, doubled and repeated: the words that make a realignment hard. */
const WORDS = (
  "il la un di a è e che non per con sono mamma banana nonno nonna tetto letto gatto tutto " +
  "perché città più così anno anni sasso casa cassa pala palla sera serra mano mani canto " +
  "cantano dormono assassino sassofono barbabietola tartaruga cocco cucù papà pepe quando " +
  "dove acqua giallo rosso libro scrivere tastiera finestra piccolo grande sempre lettera " +
  "l'albero dell'acqua un'amica stanno ancora adesso domani lavorare insieme amico amica " +
  "strada bello bella mondo vento montagna cielo mare isola fiume giorno notte"
).split(" ");

/** What a finger may hit by mistake. */
export const KEYS = characters("abcdefghijklmnopqrstuvwxyzàèéìòù',. ");

/** A text of a number of words, with a comma here and there and a full stop at the end. */
export function textOf(random: Random, words: number): string {
  const text = Array.from({ length: words }, (_, index) => {
    const mark = index < words - 1 && random() < 0.12 ? "," : "";
    return pick(random, WORDS) + mark;
  });
  return `${text.join(" ")}.`;
}

/** Indented lines, with an empty one now and then. */
export function codeOf(random: Random, lines: number): string {
  return Array.from({ length: lines }, (_, index) => {
    if (index > 0 && index < lines - 1 && random() < 0.15) return "";
    const words = Array.from({ length: 1 + below(random, 4) }, () => pick(random, WORDS));
    return " ".repeat(2 * below(random, 4)) + words.join(" ") + pick(random, [";", " {", "()", ""]);
  }).join("\n");
}

export const SLIPS = ["skip", "extra", "double", "swap", "other"] as const;

/** The keys of somebody who types a text and makes one mistake, before its last letter. */
export function slip(random: Random, text: string, kind: (typeof SLIPS)[number]): string[] {
  const typed = characters(text);
  const at = below(random, typed.length - 1);
  const [letter = "", next = ""] = typed.slice(at);
  const wrong = pick(
    random,
    KEYS.filter((key) => key !== letter),
  );
  if (kind === "skip") typed.splice(at, 1);
  if (kind === "extra") typed.splice(at, 0, wrong);
  if (kind === "double") typed.splice(at, 0, letter);
  if (kind === "swap") typed.splice(at, 2, next, letter);
  if (kind === "other") typed.splice(at, 1, wrong);
  return typed;
}

/**
 * The keys of a careless typist: slips, corrections, whole words erased, bursts of rubbish. They
 * do not look at the screen, so the engine cannot expect any sense from them.
 */
export function mess(random: Random, text: string, rate: number): string[] {
  const letters = characters(text);
  const typed: string[] = [];
  for (let at = 0; at < letters.length; at++) {
    const letter = letters[at] ?? "";
    if (random() > rate) {
      typed.push(letter);
      continue;
    }
    const kind = pick(random, ["skip", "extra", "swap", "other", "fix", "word", "burst"]);
    if (kind === "extra") typed.push(pick(random, KEYS), letter);
    if (kind === "swap") typed.push(letters[++at] ?? "", letter);
    if (kind === "other") typed.push(pick(random, KEYS));
    if (kind === "fix") {
      // They notice after a few more letters, and go back.
      const more = below(random, 4);
      typed.push(pick(random, KEYS), ...letters.slice(at + 1, at + 1 + more));
      typed.push(...Array.from({ length: 1 + more }, () => ERASE), letter);
    }
    if (kind === "word") typed.push(ERASE_WORD);
    if (kind === "burst")
      typed.push(...Array.from({ length: 9 }, () => pick(random, KEYS)), letter);
  }
  return typed.filter(Boolean);
}

/** Gives a time to every key, the way people do: a keyboard asks for news every 8 ms. */
export function timed(random: Random, keys: readonly string[], step = 8): Stroke[] {
  const bell = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  let at = 0;
  return keys.map((key, index) => {
    if (index > 0) at += Math.max(1, Math.round(Math.exp(5 + 0.45 * bell()) / step)) * step;
    return { key, at, hold: Math.max(1, Math.round((105 + 22 * bell()) / step)) * step };
  });
}

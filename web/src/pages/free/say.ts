/** The words for a speed test, and for how much of a text is behind. */
import type { Test } from "../../learn/free";
import { m } from "../../paraglide/messages";

const NAMES = {
  s: { words: m.free_test_seconds_words, sentences: m.free_test_seconds_sentences },
  w: { words: m.free_test_count_words, sentences: m.free_test_count_sentences },
};

export const nameOf = ({ amount, unit, of }: Test): string => NAMES[unit][of]({ amount });

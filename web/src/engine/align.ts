/** What became of one typed character: the letter it belongs to, and whether it was that letter. */
export interface Step {
  /** Place among the wanted letters. */
  readonly letter: number;
  /** `held` is a character too many, met by the letter that comes after it. */
  readonly did: "right" | "wrong" | "held";
}

export interface Reading {
  /** Letters wrong, missing, too many, or swapped with their neighbour. */
  readonly cost: number;
  /** One for each typed character. */
  readonly steps: readonly Step[];
}

/**
 * The reading of what was typed that needs the fewest mistakes: the distance of Damerau and
 * Levenshtein. Among equal ones it takes the one that puts the mistakes first, where the person
 * went wrong.
 */
export function read(typed: readonly string[], wanted: readonly string[]): Reading {
  const width = wanted.length + 1;
  // cost[i * width + j]: how much it takes from character i and letter j to the end of both. Two
  // lines skipped are more than 255 letters.
  const cost = new Uint16Array((typed.length + 1) * width);
  const from = (i: number, j: number) =>
    i <= typed.length && j < width ? (cost[i * width + j] ?? 0) : Number.POSITIVE_INFINITY;
  const swapped = (i: number, j: number) =>
    i + 1 < typed.length &&
    j + 1 < wanted.length &&
    typed[i] === wanted[j + 1] &&
    typed[i + 1] === wanted[j];

  for (let i = typed.length; i >= 0; i--) {
    for (let j = wanted.length; j >= 0; j--) {
      if (i === typed.length) cost[i * width + j] = wanted.length - j;
      else if (typed[i] === wanted[j]) cost[i * width + j] = from(i + 1, j + 1);
      else {
        cost[i * width + j] =
          1 +
          Math.min(
            swapped(i, j) ? from(i + 2, j + 2) : Number.POSITIVE_INFINITY,
            from(i + 1, j + 1),
            from(i, j + 1),
            from(i + 1, j),
          );
      }
    }
  }

  const steps: Step[] = [];
  let letter = 0;
  while (steps.length < typed.length) {
    const i = steps.length;
    const rest = from(i, letter) - 1;
    if (typed[i] === wanted[letter]) steps.push({ letter: letter++, did: "right" });
    else if (swapped(i, letter) && from(i + 2, letter + 2) === rest) {
      // Two keys in the wrong order are one mistake: the second letter is innocent.
      steps.push({ letter: letter++, did: "wrong" }, { letter: letter++, did: "right" });
    } else if (from(i + 1, letter + 1) === rest) steps.push({ letter: letter++, did: "wrong" });
    else if (from(i, letter + 1) === rest) letter++;
    else steps.push({ letter, did: "held" });
  }
  return { cost: from(0, 0), steps };
}

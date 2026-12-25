/** The kinds of text, and their names. */
import { testAt } from "../../learn/free";
import { sortIn } from "../../learn/measure";
import { findStop } from "../../learn/path";
import type { Course } from "../../learn/types";
import type { Run } from "../../model";
import { m } from "../../paraglide/messages";

export type Kind = "text" | "words" | "keys" | "code" | "games";

const NAMES: Readonly<Record<Kind, () => string>> = {
  text: m.me_kind_text,
  words: m.me_kind_words,
  keys: m.me_kind_keys,
  code: m.me_kind_code,
  games: m.me_kind_games,
};

export const kindName = (kind: Kind): string => NAMES[kind]();

const LANGUAGE = new Set(["sentences", "text", "challenge", "hard"]);

export function kindIn(course: Course): (run: Run) => Kind {
  const sortOf = sortIn(course);
  return (run) => {
    const { place, glue } = run;
    if (glue === "\n") return "code";
    if (sortOf(run) === "paced") return "games";
    if (testAt(place)?.of === "words") return "words";
    const found = findStop(course, place);
    // A stop that the course does not have any more was an exercise like the others.
    if (!found) return /^(?:pairs|stop):/u.test(place) ? "keys" : "text";
    const { stop, unit } = found;
    if (stop.kind === "words") return "words";
    const language = unit.kind === "sentences" || unit.kind === "texts";
    return language && LANGUAGE.has(stop.kind) ? "text" : "keys";
  };
}

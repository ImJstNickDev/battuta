/** What a run was, in words. */
import { isCovered } from "../../learn/free";
import type { Course, Names, Unit } from "../../learn/types";
import { partsOf, type Run } from "../../model";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import { longDay } from "./say";

const nameOf = (names: Names): string => names[getLocale()] ?? names["en"] ?? "";

const others: Readonly<Record<string, () => string>> = {
  start: m.me_place_start,
  exam: m.me_place_exam,
  test: m.me_place_test,
  text: m.me_place_text,
  duel: m.me_place_duel,
  race: m.me_place_race,
  book: m.me_place_book,
  hard: m.me_place_hard,
};

const games: Readonly<Record<string, () => string>> = {
  rain: m.free_rain,
  echo: m.free_echo,
  beat: m.free_beat,
};

/** The unit, or the group of units, that an id begins with: `it.fj` for `it.fj.3`. */
function namedBy({ units, sections, branches }: Course, id: string): string | undefined {
  const all: readonly Pick<Unit, "id" | "names">[] = [
    ...units,
    ...branches.flatMap((branch) => branch.units),
    ...sections,
    ...branches,
  ];
  const found = all
    .filter((one) => id === one.id || id.startsWith(`${one.id}.`))
    .toSorted((one, two) => two.id.length - one.id.length)[0];
  return found && nameOf(found.names);
}

export function placeName({ place }: Pick<Run, "place">, course: Course | undefined): string {
  const [kind = "", ...rest] = partsOf(place);
  const id = rest.join(".");
  if (kind === "test" && isCovered(place)) return m.me_place_covered();
  if (kind === "repair") return m.me_place_repair({ day: longDay(id) });
  if (kind === "pairs") return m.me_place_pairs({ pairs: pairsIn(place).join(", ") });
  if (kind === "words") return m.me_place_words({ words: askedAt(place).split("-").join(", ") });
  if (kind === "game") return games[rest[0] ?? ""]?.() ?? m.me_kind_games();
  if (kind === "book") {
    const book = course?.branches.find((one) => one.book === rest.slice(0, 2).join("/"));
    if (book) return nameOf(book.names);
  }
  const name = course && namedBy(course, id);
  if (name && kind === "stop") return name;
  if (name && kind === "review") return m.me_place_review({ name });
  if (name && kind === "skip") return m.me_place_skip({ name });
  if (name && kind === "hard") return m.me_place_hard_of({ name });
  return others[kind]?.() ?? m.me_place_stop();
}

const askedAt = (place: string) => decodeURIComponent(place.slice(place.indexOf(".") + 1));

/** `pairs:it.ch-sc`. A pair can be made of a hyphen too: what counts is its length. */
function pairsIn(place: string): readonly string[] {
  const letters = Array.from(askedAt(place));
  return letters.flatMap((one, at) => (at % 3 === 0 ? [one + (letters[at + 1] ?? "")] : []));
}

/**
 * Where some pairs of letters, or some words, are practised. A place has no accents:
 * `pairs:it.ch-h%C3%A9`.
 */
export const trainingOf = (
  language: string,
  some: readonly string[],
  what: "pairs" | "words" = "pairs",
): string =>
  `/type/${encodeURIComponent(`${what}:${language}.${some.map(encodeURIComponent).join("-")}`)}`;

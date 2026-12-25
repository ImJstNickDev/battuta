/** What the numbers of `web/src/metrics` have to know about the course and about the keyboard. */
import type { Run } from "../model";
import type { Sort } from "../metrics/run";
import type { Hand, Reach } from "../metrics/times";
import { chordsFor, fingerOf, placeOf } from "./layouts";
import { firstLate } from "./course";
import { isLook } from "./look";
import { findStop } from "./path";
import type { Course, Layout, Unit } from "./types";

/**
 * Which keys and fingers give a character on a keyboard. `onPad`: the digits come from the keypad,
 * so no finger of the row above the letters has typed them.
 */
export function handOn(layout: Layout, onPad = false): Hand {
  const known = new Map<string, readonly Reach[]>();
  return (character) => {
    let reaches = known.get(character);
    if (!reaches) {
      reaches =
        onPad && /^\d$/u.test(character)
          ? []
          : chordsFor(layout, character).flatMap(({ code, shift, altGr }) => {
              const place = placeOf(code, layout.shape);
              return place ? [{ finger: fingerOf(layout, code), ...place, shift, altGr }] : [];
            });
      known.set(character, reaches);
    }
    return reaches;
  };
}

/** Where the text is real language, whoever chose it. */
const FREE = new Set(["test", "exam", "text", "book", "duel", "race"]);
/** Units about doubled letters, or one hand, are made of harder words than a page is. */
const ORDINARY = /^(?:words:\d|sentences:|file:)/u;

/** The file that the texts of a unit come from: `long.txt` for `file:long.txt#6-17`. */
const pageOf = (source = "") => /^file:([^#]+)/u.exec(source)?.[1];

/**
 * What a run is good for. The speed of two texts can be compared only when both are language and
 * all the letters are there: every new key makes everybody slower for a while.
 */
export function sortIn(course: Course): (run: Pick<Run, "place" | "glue" | "score">) => Sort {
  // The rows of the keys bring the alphabet: what comes after them is accents, capitals and marks.
  const whole = course.units.find(({ group }) => group === firstLate(course));
  const letters = [...(whole?.known ?? [])].filter((key) => /^[\p{Ll}\p{Lo}]$/u.test(key));
  const path = new Set(course.units.map(({ id }) => id));
  // Most branches are made of code, numbers and tongue twisters. The one about typing has the
  // sentences and the pages of the path: without it, nobody would get faster after the path.
  const pages = new Set(course.units.flatMap(({ source }) => pageOf(source) ?? []));
  const asOnThePath = ({ source = "" }: Unit) =>
    source.startsWith("sentences:") || pages.has(pageOf(source) ?? "");
  // The same stops come back for years, and looking for one means to go through all of them.
  const stops = new Map<string, ReturnType<typeof findStop>>();
  return ({ place, glue, score }) => {
    const [where = ""] = place.split(":");
    // The game sets the time, or the memory does. A run says it by itself, with the words that it
    // counted: its stop may be another one by now, because the course changes.
    if (score.words || glue === "" || where === "game") return "paced";
    if (isLook(place)) return "practice";
    if (FREE.has(where)) return glue === " " ? "text" : "practice";
    if (!stops.has(place)) stops.set(place, findStop(course, place));
    const found = stops.get(place);
    if (!found) return "practice";
    const { stop, unit } = found;
    const language =
      (path.has(unit.id) || asOnThePath(unit)) &&
      ORDINARY.test(unit.source ?? "") &&
      ["words", "sentences", "text", "challenge", "hard"].includes(stop.kind);
    return glue === " " && language && letters.every((key) => unit.known.has(key))
      ? "text"
      : "practice";
  };
}

/** Stops with a text of their own. The words of the others come back, the more so in an exercise. */
const WHOLE = new Set(["sentences", "text", "challenge", "hard"]);

/** The runs whose words had hardly been typed before: sentences, pages, code, tests. */
export function wholeIn(course: Course): (run: Pick<Run, "place">) => boolean {
  const stops = new Map<string, boolean>();
  return ({ place }) => {
    if (FREE.has(place.split(":")[0] ?? "")) return !isLook(place);
    let whole = stops.get(place);
    if (whole === undefined)
      stops.set(place, (whole = WHOLE.has(findStop(course, place)?.stop.kind ?? "")));
    return whole;
  };
}

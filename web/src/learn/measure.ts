/** What the numbers of `web/src/metrics` have to know about the course and about the keyboard. */
import type { Run } from "../model";
import type { Sort } from "../metrics/run";
import type { Hand, Reach } from "../metrics/times";
import { chordsFor, fingerOf, placeOf } from "./layouts";
import { firstLate } from "./course";
import { findStop } from "./path";
import type { Course, Layout } from "./types";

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
              return place ? [{ finger: fingerOf(code), ...place, shift, altGr }] : [];
            });
      known.set(character, reaches);
    }
    return reaches;
  };
}

/** Where the text is real language, whoever chose it. */
const FREE = new Set(["test", "exam", "text", "book", "duel", "race", "start"]);
/** The game sets the time, or the memory does. */
const PACED = new Set(["rain", "echo", "beat"]);
/** Units about doubled letters, or one hand, are made of harder words than a page is. */
const ORDINARY = /^(?:words:\d|sentences:|file:)/u;

/**
 * What a run is good for. The speed of two texts can be compared only when both are language and
 * all the letters are there: every new key makes everybody slower for a while.
 */
export function sortIn(course: Course): (run: Pick<Run, "place" | "glue" | "score">) => Sort {
  // The rows of the keys bring the alphabet: what comes after them is accents, capitals and marks.
  const whole = course.units.find(({ group }) => group === firstLate(course));
  const letters = [...(whole?.known ?? [])].filter((key) => /^[\p{Ll}\p{Lo}]$/u.test(key));
  // Branches are made of code, numbers and tongue twisters.
  const path = new Set(course.units.map(({ id }) => id));
  // The same stops come back for years, and looking for one means to go through all of them.
  const stops = new Map<string, ReturnType<typeof findStop>>();
  return ({ place, glue, score }) => {
    const [where = ""] = place.split(":");
    if (score.words || glue === "" || where === "game") return "paced";
    if (FREE.has(where)) return glue === " " ? "text" : "practice";
    if (!stops.has(place)) stops.set(place, findStop(course, place));
    const found = stops.get(place);
    if (!found) return "practice";
    const { stop, unit } = found;
    if (PACED.has(stop.kind)) return "paced";
    const language =
      path.has(unit.id) &&
      ORDINARY.test(unit.source ?? "") &&
      ["words", "sentences", "text", "challenge", "hard"].includes(stop.kind);
    return glue === " " && language && letters.every((key) => unit.known.has(key))
      ? "text"
      : "practice";
  };
}

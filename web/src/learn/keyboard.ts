/** The path on the keyboard, and with the hands, that somebody has, whatever language they type. */
import { assemble, firstLate } from "./course";
import { canType, gripOn } from "./layouts";
import type { Course, Layout, Names, Unit } from "./types";

/**
 * The same course on a certain keyboard.
 *
 * The first rows teach where the fingers go: on an American keyboard the right little finger rests
 * on `;`, whatever language it types, and Italian meets its `ò` later, with the other accents.
 * Nobody is asked for a character that their keyboard does not have: a unit that teaches only
 * those is not on their path. Units keep their ids, so the path goes on after a change of keyboard.
 */
export function courseFor(course: Course, layout: Layout): Course {
  const swaps = new Map<string, string>();
  for (const [key, code] of Object.entries(course.places ?? {})) {
    const own = layout.keys[code]?.[0];
    if (typeof own === "string" && own !== key) swaps.set(key, own);
  }
  const swap = (text: string) => Array.from(text, (key) => swaps.get(key) ?? key).join("");
  const late = course.sections.findIndex(({ id }) => id === firstLate(course));
  const rows = new Set(course.sections.slice(0, late).map(({ id }) => id));

  const { alone } = gripOn(layout);
  const called = (unit: Unit): Unit => {
    if (!alone || !unit.alone) return unit;
    const { reason: _, ...rest } = unit;
    return { ...rest, ...unit.alone };
  };

  const units = course.units.map(called).flatMap((unit): Unit[] => {
    const inRows = rows.has(unit.group);
    const wanted = inRows ? unit.keys.map(swap) : unit.keys;
    const keys = wanted.filter((key) => canType(layout, key));
    if (wanted.length > 0 && keys.length === 0) return [];
    if (unit.without && !canType(layout, unit.source ?? ""))
      return [{ ...unit, names: unit.without }];
    if (keys.join("") === unit.keys.join("") && !unit.drill) return [unit];
    const renamed = unit.kind === "keys" && keys.join("") !== unit.keys.join("");
    return [
      {
        ...unit,
        keys,
        ...(unit.drill && inRows && { drill: unit.drill.map(swap) }),
        ...(renamed && { names: namesOf(keys, unit.names) }),
      },
    ];
  });
  const left = new Set(units.map(({ id }) => id));
  const instead: Record<string, string> = {};
  let next = units.at(-1)?.id ?? "";
  for (const { id } of course.units.toReversed())
    if (left.has(id)) next = id;
    else instead[id] = next;
  const branches = course.branches.map((one) => ({ ...one, units: one.units.map(called) }));
  return assemble({
    ...course,
    units,
    branches,
    ...(left.size < course.units.length && { instead }),
  });
}

/** "A e ;", in every language of the interface. */
function namesOf(keys: readonly string[], names: Names): Names {
  const capitals = keys.map((key) => key.toUpperCase());
  return Object.fromEntries(
    Object.keys(names).map((locale) => [locale, new Intl.ListFormat(locale).format(capitals)]),
  );
}

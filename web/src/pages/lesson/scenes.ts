/** What there is to see after the end of a stop, one scene at a time. */
import params from "../../../../shared/params.json";
import { levelName } from "../../app/levels";
import { named } from "../../app/names";
import { inFigures } from "../../app/numbers";
import type { Ground } from "../../app/Page.svelte";
import { daysBetween } from "../../game/calendar";
import { repairedBy } from "../../game/streak";
import type { Course, Unit } from "../../learn/types";
import { groundOf } from "../../look/stairs";
import { figureOf, type Settings } from "../../model";
import { m } from "../../paraglide/messages";
import type { Outcome } from "../../state/app.svelte";
import { weekday, widest } from "../path/items";
import { familiesOf } from "../path/place";

export interface Scene {
  readonly ground: Ground;
  readonly title: string;
  /** Only what the title and the steps do not say. */
  readonly lead?: string;
  /** Steps behind, the white one where the ball lands, and those to come. */
  readonly behind: readonly string[];
  readonly name: string;
  readonly detail: string;
  readonly ahead: readonly string[];
  /** Balls to look at: on the white step, then on those to come. */
  readonly looks?: readonly string[];
  /** Another way to go on. */
  readonly link?: { readonly label: string; readonly to: string };
}

/** What can only be won. The shop knows the names of all the rest. */
export const PRIZES: Readonly<Record<string, () => string>> = {
  "ball.moon": m.shop_item_ball_moon,
  "ball.sun": m.shop_item_ball_sun,
  "ball.gold": m.shop_item_ball_gold,
  "metronome.baton": m.shop_item_metronome_baton,
  "colours.aurora": m.shop_item_colours_aurora,
  "voice.bells": m.shop_item_voice_bells,
  "voice.organ": m.shop_item_voice_organ,
  "trail.footprints": m.shop_item_trail_footprints,
  "trail.comet": m.shop_item_trail_comet,
  "party.fireworks": m.shop_item_party_fireworks,
  "typeface.calligraphy": m.shop_item_typeface_calligraphy,
  "title.month": m.shop_item_title_month,
  "title.year": m.shop_item_title_year,
  "title.wind": m.shop_item_title_wind,
  "plate.laurel": m.shop_item_plate_laurel,
};
const prizeName = (id: string) => PRIZES[id]?.() ?? "";
const slotOf = (id: string) => id.split(".")[0] ?? "";

const NAMES = params.level.names.map(([, name]) => String(name));
const pauses = (count: number) => m.lesson_scene_pause_name({ count });
const minutes = (count: number) => m.lesson_scene_minutes({ count });

/** The cheapest ball: with its price in hand, points are worth knowing about. */
export const FIRST = { id: "ball.lemon", price: 300 };

/**
 * First what the typing has opened, then what the day has given, then what comes with the points,
 * and at the end the hands, that may need a rest.
 * Whatever is missing here has not happened. `earned` are all the points so far, `everyday` is the
 * speed, in letters a minute, of whoever is quick enough to type like this everywhere.
 */
export function scenesOf(
  {
    before,
    after,
    points,
    streak,
    firstToday,
    opened,
    over,
    pause,
    won,
    run,
    full,
    unrested,
  }: Outcome,
  unit: Unit | undefined,
  course: Course,
  { form, level, unit: speedUnit }: Pick<Settings, "form" | "level" | "unit">,
  today: string,
  earned: number,
  everyday?: number,
): readonly Scene[] {
  const scenes: Scene[] = [];

  const section =
    opened && opened.group !== unit?.group
      ? course.sections.find(({ id }) => id === opened.group)
      : undefined;
  if (opened && section) {
    const last = course.sections.find(({ id }) => id === unit?.group);
    const { units } = section;
    scenes.push({
      ground: groundOf(opened.number - 1),
      title: m.lesson_scene_section({ name: named(section.names) }),
      lead: m.lesson_scene_section_more({ units: units.length }),
      behind: last ? [named(last.names)] : [],
      name: named(opened.names),
      detail: m.path_next_unit({ number: 1 }),
      ahead: units.slice(1, 5).map(({ names }) => named(names)),
    });
  }

  if (over && unit) {
    const branch = course.branches.find(({ id }) => id === unit.group);
    const { sections, branches } = course;
    const others = familiesOf({ ...course, branches: branches.filter((one) => one !== branch) })
      .map(({ names }) => named(names))
      .toSorted((a, b) => widest(a) - widest(b));
    scenes.push({
      ground: "mint",
      title: branch ? m.lesson_scene_branch({ name: named(branch.names) }) : m.lesson_scene_path(),
      lead: m.lesson_scene_over_more(),
      behind: branch ? [] : sections.slice(-1).map(({ names }) => named(names)),
      name: m.path_choose(),
      detail: "",
      // The last step is the widest one.
      ahead: [...others.slice(0, 3), ...others.slice(3).slice(-1)],
    });
  }

  if (everyday) {
    scenes.push({
      ground: "mint",
      title: m.lesson_scene_everyday(),
      lead: m.lesson_scene_everyday_more(),
      behind: [""],
      name: inFigures(figureOf(everyday, speedUnit)),
      detail: speedUnit === "words" ? m.me_words_unit() : m.me_letters_unit(),
      ahead: [
        m.lesson_scene_everyday_mail(),
        m.lesson_scene_everyday_chat(),
        m.lesson_scene_everyday_work(),
      ],
    });
  }

  // The end of the long exercise that saves them has counted them already.
  // Midnight has passed while somebody was typing: the day that is done is the one before.
  const late = daysBetween(run.day, today);
  if (firstToday && !repairedBy(run) && streak.days > 0 && late <= 1) {
    const { days, longest } = streak;
    const past = Math.min(3, days - 1);
    const best = days > 3 && days === longest;
    scenes.push({
      ground: "sky",
      title: m.lesson_scene_streak({ days }),
      lead: late
        ? m.lesson_scene_streak_late({ next: days + 1 })
        : best
          ? m.lesson_scene_streak_best()
          : m.lesson_scene_streak_more({ next: days + 1 }),
      behind: Array.from({ length: past }, (_, index) => weekday(run.day, index - past)),
      name: m.lesson_scene_day({ late: late ? "yes" : "no" }),
      detail: m.lesson_scene_done(),
      ahead: [
        late ? m.lesson_today() : m.path_tomorrow(),
        late ? m.path_tomorrow() : weekday(run.day, 2),
        weekday(run.day, 3),
      ],
    });
  }

  if (pause) {
    const numbers = Array.from({ length: params.streak.pauses }, (_, index) => index + 1);
    scenes.push({
      ground: "mint",
      title: m.lesson_scene_pause(),
      lead: m.lesson_scene_pause_more(),
      behind: numbers.slice(0, streak.pauses - 1).map(pauses),
      name: pauses(streak.pauses),
      detail: "",
      ahead: numbers.slice(streak.pauses).map(pauses),
    });
  }

  if (level && after.name !== before.name) {
    const at = NAMES.indexOf(after.name);
    const name = levelName(after.name, form);
    scenes.push({
      ground: "lilac",
      title: m.lesson_scene_level({ name }),
      behind: NAMES.slice(Math.max(0, at - 2), at).map((one) => levelName(one, form)),
      name,
      detail: m.lesson_scene_level_name({ level: after.number }),
      ahead: NAMES.slice(at + 1, at + 4).map((one) => levelName(one, form)),
    });
  }

  if (earned >= FIRST.price && earned - points < FIRST.price) {
    const { price } = FIRST;
    scenes.push({
      ground: "lime",
      title: m.lesson_scene_shop(),
      lead: m.lesson_scene_shop_more(),
      behind: [],
      name: m.shop_item_ball_lemon(),
      detail: m.lesson_points({ count: price, points: inFigures(price) }),
      ahead: [
        m.shop_item_ball_button(),
        m.shop_item_ball_tennis(),
        m.shop_item_ball_marble(),
        m.shop_item_ball_record(),
      ],
      looks: [FIRST.id, "ball.button", "ball.tennis", "ball.marble", "ball.record"],
      link: { label: m.lesson_scene_prize_see(), to: "/shop" },
    });
  }

  const [prize, ...others] = won;
  if (prize) {
    scenes.push({
      ground: "sun",
      title: m.lesson_scene_prize({ count: won.length }),
      behind: others.map(prizeName),
      name: prizeName(prize),
      detail: m.lesson_scene_prize_slot({ slot: slotOf(prize) }),
      ahead: ["", "", "", ""],
      ...(slotOf(prize) === "ball" && { looks: [prize] }),
      link: { label: m.lesson_scene_prize_see(), to: "/shop" },
    });
  }

  if (full) {
    const most = params.points.minutesADay;
    scenes.push({
      ground: "lime",
      title: m.lesson_scene_full(),
      lead: m.lesson_scene_full_more({ minutes: most }),
      behind: [minutes(most - 20), minutes(most - 10)],
      name: minutes(most),
      detail: m.lesson_today(),
      ahead: ["", "", ""],
    });
  }

  if (unrested > 0) {
    scenes.push({
      ground: "sky",
      title: m.lesson_scene_rest(),
      lead: m.lesson_scene_rest_more({ minutes: params.rest.lasting }),
      behind: [minutes(unrested - 20), minutes(unrested - 10)],
      name: minutes(unrested),
      detail: m.lesson_scene_rest_name(),
      ahead: ["", "", ""],
      link: { label: m.lesson_to_path(), to: "/" },
    });
  }
  return scenes;
}

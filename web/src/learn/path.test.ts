import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Event, Run } from "../model";
import { type CourseFile, readCourse } from "./course";
import { branchPathOf, findStop, marksOf, pathOf, skipOf, usualOf } from "./path";
import type { Course, PathState } from "./types";

const FILE: CourseFile = JSON.parse(
  readFileSync(new URL("../../../content/languages/it/course.json", import.meta.url), "utf8"),
);
const COURSE = readCourse(FILE);
const MINUTE = 60_000;

let clock = 0;

interface Try {
  readonly accuracy?: number;
  /** Letters a minute. */
  readonly speed?: number;
  readonly typed?: number;
  readonly words?: { readonly taken: number; readonly all: number };
  /** Nothing in the rain. */
  readonly glue?: "" | " ";
  readonly at?: number;
}

function run(place: string, one: Try = {}): Run {
  const { accuracy = 97, speed = 100, typed = 200, words, glue = " " } = one;
  const { at = (clock += MINUTE) } = one;
  const score = {
    version: 1,
    typed,
    right: Math.ceil((typed * accuracy) / 100),
    kept: typed,
    time: (typed * MINUTE) / speed,
    ...(words && { words }),
  } as const;
  const day = "2026-12-25";
  const text = { lines: ["fj fj"], glue, manner: "stop", grain: 0.1 } as const;
  return {
    id: `run-${at}-${place}`,
    at,
    day,
    place,
    language: "it",
    layout: "it-windows",
    ...text,
    score,
  };
}

const start = (unit: string, at = (clock += MINUTE)): Event => ({
  id: `start-${at}`,
  at,
  day: "2026-12-25",
  kind: "start",
  data: { language: "it", unit },
});

const placeNow = (path: PathState) => path.stopsOf(path.unit)[path.at]?.place ?? "";

/** How far a path has come: it can only grow. */
const spot = (path: PathState) =>
  path.finished ? Infinity : path.course.units.indexOf(path.unit) * 100 + path.at;

/** Types what the path asks for, until it is over or somebody has seen enough. */
function learn(
  course: Course,
  how: (place: string, tries: number) => Try,
  runs: Run[] = [],
  until = (path: PathState) => path.finished,
): { readonly path: PathState; readonly runs: Run[] } {
  const tries = new Map<string, number>();
  let path = pathOf(course, runs, []);
  for (let step = 0; step < 3000 && !until(path); step++) {
    const place = placeNow(path);
    const times = (tries.get(place) ?? 0) + 1;
    tries.set(place, times);
    runs.push(run(place, how(place, times)));
    const next = pathOf(course, runs, []);
    if (spot(next) < spot(path)) throw new Error(`back from ${place} to ${placeNow(next)}`);
    path = next;
  }
  return { path, runs };
}

/** A short course, for the learners who need many tries. */
const SHORT = readCourse({ ...FILE, sections: FILE.sections.slice(2, 5), branches: [] });
const unitOf = (path: PathState, id: string) => {
  const unit = path.course.units.find((one) => one.id === id);
  if (!unit) throw new Error(id);
  return unit;
};
const statesOf = (path: PathState, id: string) => path.stopsOf(unitOf(path, id));

/** Whether that precision passes the challenge of a unit. */
const passed = (id: string, accuracy: number) => {
  const path = pathOf(COURSE, [run(`stop:${id}.challenge`, { accuracy })], []);
  return path.stateOf(unitOf(path, id)) === "done";
};

/** Stars of a run, for somebody who writes 100 letters a minute as a rule. */
const starsFor = (one: Try, usual = 100) =>
  Object.values(marksOf(run("test:60s", one), usual)).filter(Boolean).length;

const branch = (id: string) => {
  const found = COURSE.branches.find((one) => one.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe("the path of a learner", () => {
  it("goes from the first key to the end when everything goes well", () => {
    const { path, runs } = learn(COURSE, () => ({}));
    expect(path.finished).toBe(true);
    // Every stop once, except the hard ones: nobody has to do them.
    const stops = COURSE.units
      .flatMap(({ stops: all }) => all)
      .filter(({ kind }) => kind !== "hard");
    expect(runs.map(({ place }) => place)).toEqual(stops.map(({ id }) => `stop:${id}`));
    expect(path.skipped.size).toBe(0);
    expect(
      statesOf(path, "it.fj").every(({ stars, state }) => stars === 3 && state === "done"),
    ).toBe(true);
  });

  it("adds a review for every stop of somebody who is always under 85, and still lets them on", () => {
    const { path, runs } = learn(SHORT, (place) => ({
      accuracy: place.endsWith("challenge") ? 95 : 80,
    }));
    expect(path.finished).toBe(true);
    const places = runs.map(({ place }) => place).slice(0, 7);
    expect(places).toEqual([
      "stop:it.vm.1",
      "stop:it.vm.2",
      "review:it.vm.1",
      "stop:it.vm.3",
      "review:it.vm.2",
      "stop:it.vm.4",
      "review:it.vm.3",
    ]);
    const states = statesOf(path, "it.vm");
    expect(states.at(-1)?.stop.kind).toBe("challenge");
    expect(states.every(({ stars, stop }) => stars === (stop.kind === "challenge" ? 3 : 1))).toBe(
      true,
    );
    expect(new Set(states.map(({ stop }) => stop.id)).size).toBe(states.length);
    expect(states[2]?.because?.place).toBe("stop:it.vm.1");
  });

  it("asks again for a challenge failed three times, with one review before it", () => {
    const { path, runs } = learn(SHORT, (place, tries) => ({
      accuracy: place.endsWith("challenge") && tries <= 3 ? 70 : 97,
    }));
    expect(path.finished).toBe(true);
    const first = runs.filter(({ place }) => place.includes("it.vm.challenge"));
    expect(first.map(({ place }) => place.split(":")[0])).toEqual([
      "stop",
      "review",
      "stop",
      "stop",
      "stop",
    ]);
  });

  it("asks for less and less at every try, so that nobody stays before a challenge for ever", () => {
    const asked: (number | undefined)[] = [];
    const { path } = learn(
      COURSE,
      () => ({ accuracy: 70 }),
      [],
      (now) => {
        const { stop, place } = now.stopsOf(now.unit)[now.at] ?? {};
        if (place === "stop:it.fj.challenge") asked.push(stop?.needed);
        return now.finished;
      },
    );
    expect(asked).toEqual([90, 88, 84, 78, 70]);
    expect(path.finished).toBe(true);
    // Nobody has to jump ahead, or to win a pause: there it stays the same.
    const wants = (places: readonly string[]) =>
      pathOf(
        COURSE,
        places.flatMap((place) => Array.from({ length: 9 }, () => run(place, { accuracy: 88 }))),
        [],
      );
    expect(wants(["skip:it.fj", "skip:it.home"]).unit.id).toBe("it.fj");
    expect(statesOf(wants(["hard:it.home"]), "it.first").at(-1)?.stop.needed).toBe(95);
  });

  it("opens the next unit at 90 while the letters are new, then at 95", () => {
    expect([passed("it.three-rows", 89.5), passed("it.three-rows", 90)]).toEqual([false, true]);
    expect([passed("it.common-100", 94.5), passed("it.common-100", 95)]).toEqual([false, true]);
  });
});

describe("jumping", () => {
  it("puts a unit behind with its challenge, and a section with one of its own", () => {
    const one = pathOf(COURSE, [run("skip:it.fj")], []);
    expect(one.unit.id).toBe("it.dk");
    expect([...one.skipped]).toEqual(["it.fj"]);
    expect(
      statesOf(one, "it.fj").every(({ state, stars }) => state === "done" && stars === 0),
    ).toBe(true);

    const all = pathOf(COURSE, [run("stop:it.fj.challenge"), run("skip:it.home")], []);
    expect(all.unit.id).toBe("it.ru");
    expect(all.skipped.has("it.fj")).toBe(false);
    expect(all.skipped.has("it.dk")).toBe(true);
  });

  it("leaves the path where it was when it fails", () => {
    const path = pathOf(COURSE, [run("skip:it.home", { accuracy: 89 })], []);
    expect(placeNow(path)).toBe("stop:it.fj.1");
    expect(path.stopsOf(path.unit)).toHaveLength(path.unit.stops.length);
  });

  it("goes from section to section up to the end", () => {
    const runs = COURSE.sections.map(({ id }) => run(`skip:${id}`));
    expect(pathOf(COURSE, runs, []).finished).toBe(true);
    expect(pathOf(COURSE, runs, []).unit.id).toBe("it.page");
  });
});

describe("beginning in the middle", () => {
  it("puts behind what comes before the first test, and goes on from there", () => {
    const events = [start("it.common-100")];
    const path = pathOf(COURSE, [], events);
    expect(placeNow(path)).toBe("stop:it.common-100.1");
    expect(path.skipped.size).toBe(30);
    const later = pathOf(COURSE, [run("stop:it.common-100.challenge")], events);
    expect(later.unit.id).toBe("it.common-400");
  });

  it("obeys the latest beginning, also when it is an earlier unit", () => {
    const runs = [run("stop:it.ru.challenge")];
    const events = [start("it.fj"), start("it.common-100", 1)];
    const path = pathOf(COURSE, runs, events);
    expect(path.unit.id).toBe("it.fj");
    // What was passed is still passed: the path hops over it when it gets there.
    expect(path.stateOf(unitOf(path, "it.ru"))).toBe("done");
    expect(pathOf(COURSE, [...runs, run("skip:it.home")], events).unit.id).toBe("it.ei");
  });

  it("ignores a unit that it does not know", () => {
    expect(pathOf(COURSE, [], [start("it.nowhere"), start("en.ru")]).unit.id).toBe("it.fj");
  });
});

describe("the path never moves back", () => {
  const { runs, path } = learn(
    COURSE,
    () => ({}),
    [],
    ({ unit, at }) => unit.id === "it.ru" && at === 5,
  );

  it("when somebody does old stops again, and badly", () => {
    const again = ["stop:it.fj.1", "stop:it.fj.challenge", "stop:it.ru.1", "stop:it.ru.2"];
    const after = pathOf(
      COURSE,
      [...runs, ...again.map((place) => run(place, { accuracy: 50 }))],
      [],
    );
    expect(placeNow(after)).toBe(placeNow(path));
    expect(statesOf(after, "it.fj")[0]?.stars).toBe(3);
  });

  it("when the runs arrive in any order", () => {
    const bad = [run("stop:it.ru.6", { accuracy: 60 }), run("stop:it.ru.6")];
    const all = [...runs, ...bad];
    const turned = pathOf(COURSE, all.toReversed(), []);
    expect(placeNow(turned)).toBe(placeNow(pathOf(COURSE, all, [])));
    expect(statesOf(turned, "it.ru").filter(({ review }) => review)).toHaveLength(1);
    expect(turned.usual).toBe(pathOf(COURSE, all, []).usual);
  });

  it("when a bad first try arrives late from another device", () => {
    const [bad, second] = [
      run("stop:it.fj.1", { accuracy: 60 }),
      run("stop:it.fj.2", { accuracy: 60 }),
    ];
    const here = [1, 2, 3].map((stop) => run(`stop:it.fj.${stop}`));
    expect(placeNow(pathOf(COURSE, here, []))).toBe("stop:it.fj.4");
    // The slot of the first review is behind, the one of the second is where the ball stands.
    const merged = pathOf(COURSE, [...here, bad, second], []);
    expect(placeNow(merged)).toBe("review:it.fj.2");
    expect(statesOf(merged, "it.fj").filter(({ review }) => review)).toHaveLength(1);
    // A review that somebody has done stays, with its stars.
    const done = pathOf(COURSE, [...here, bad, second, run("review:it.fj.1")], []);
    expect(statesOf(done, "it.fj").filter(({ review }) => review)).toHaveLength(2);
  });

  it("when a new version has more units and more stops", () => {
    const [home, ...others] = FILE.sections;
    const [first, ...rest] = home?.units ?? [];
    if (!home || !first) throw new Error("no units");
    const longer: CourseFile = {
      ...FILE,
      sections: [
        {
          ...home,
          units: [
            {
              ...first,
              stops: [
                ["keys", 1],
                ["beat", 1],
                ["keys", 1],
                ["challenge", 1],
              ],
            },
            { ...first, id: "it.new" },
            ...rest,
          ],
        },
        ...others,
      ],
    };
    const after = pathOf(readCourse(longer), runs, []);
    expect(placeNow(after)).toBe(placeNow(path));
    expect(after.stateOf(unitOf(after, "it.new"))).toBe("done");
    expect(statesOf(after, "it.fj")).toHaveLength(4);
  });
});

describe("the hard stop", () => {
  it("waits after the challenge, and asks for nothing", () => {
    const before = pathOf(COURSE, [], []);
    expect(statesOf(before, "it.first").at(-1)).toMatchObject({
      place: "hard:it.home",
      state: "later",
    });
    const runs = [run("skip:it.home")];
    const open = pathOf(COURSE, runs, []);
    expect(open.unit.id).toBe("it.ru");
    expect(statesOf(open, "it.first").at(-1)?.state).toBe("now");
    const lost = pathOf(COURSE, [...runs, run("hard:it.home", { accuracy: 94 })], []);
    expect(statesOf(lost, "it.first").at(-1)?.state).toBe("now");
    const won = pathOf(COURSE, [...runs, run("hard:it.home", { accuracy: 95 })], []);
    expect(statesOf(won, "it.first").at(-1)?.state).toBe("done");
  });
});

describe("stars and speed", () => {
  it("gives one for the end, one for precision and one for the usual speed", () => {
    expect(starsFor({ accuracy: 95, speed: 100 })).toBe(3);
    expect(starsFor({ accuracy: 94, speed: 100 })).toBe(2);
    expect(starsFor({ accuracy: 95, speed: 97 })).toBe(2);
    // Both are shown as 20 words a minute, and 99 letters as 19.
    expect(starsFor({ accuracy: 95, speed: 101 }, 104)).toBe(3);
    expect(starsFor({ accuracy: 95, speed: 99 }, 104)).toBe(2);
    expect(starsFor({ accuracy: 84, speed: 300 })).toBe(1);
    expect(starsFor({ speed: 20, glue: "", words: { taken: 18, all: 20 } })).toBe(3);
    expect(starsFor({ speed: 200, glue: "", words: { taken: 17, all: 20 } })).toBe(2);
    // From memory or on the beat, where one mistake loses a whole word.
    expect(starsFor({ speed: 20, words: { taken: 16, all: 20 } })).toBe(3);
    expect(starsFor({ speed: 20, words: { taken: 15, all: 20 } })).toBe(2);
  });

  it("compares every run with the ones before it, not with the ones after", () => {
    const slow = [run("stop:it.fj.1", { speed: 50 }), run("stop:it.fj.2", { speed: 30 })];
    const path = pathOf(COURSE, [...slow, run("test:60s", { speed: 500 })], []);
    expect(statesOf(path, "it.fj").map(({ stars }) => stars)).toEqual([3, 2, 0, 0, 0, 0, 0, 0]);
  });

  it("keeps the best try", () => {
    const place = "stop:it.fj.1";
    const path = pathOf(
      COURSE,
      [run(place, { accuracy: 90 }), run(place), run(place, { accuracy: 50 })],
      [],
    );
    expect(statesOf(path, "it.fj")[0]?.stars).toBe(3);
  });

  it("takes the middle of the last ten runs that say something about speed", () => {
    expect(usualOf([], "it")).toBe(40);
    const ten = [100, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95].map((speed) =>
      run("test:60s", { speed }),
    );
    const rain = run("game:rain", { speed: 900, words: { taken: 1, all: 1 } });
    const few = run("test:60s", { speed: 900, typed: 39 });
    const english = { ...run("test:60s", { speed: 900 }), language: "en" };
    const before = run("start:it", { speed: 900 });
    const covered = run("start:it.covered", { speed: 900 });
    const old = run("test:60s.sentences.covered", { speed: 900 });
    expect(usualOf([...ten, rain, few, english, before, covered, old], "it")).toBeCloseTo(55);
  });

  it("begins from the line without looking, and leaves out the later ones", () => {
    const covered = run("start:it.covered", { speed: 20 });
    expect(usualOf([covered], "it")).toBeCloseTo(20);
    const stops = [run("stop:it.fj.1", { speed: 60 }), run("stop:it.fj.2", { speed: 45 })];
    const later = [run("start:it", { speed: 90 }), run("start:it.covered", { speed: 30 })];
    expect(usualOf([covered, ...stops, ...later], "it")).toBeCloseTo(45);
    // Version 0.9.0 has given these stars.
    const path = pathOf(COURSE, [covered, ...stops], []);
    expect(statesOf(path, "it.fj").map(({ stars }) => stars)).toEqual([3, 3, 0, 0, 0, 0, 0, 0]);
  });

  it("forgets the first line without looking when somebody answers again", () => {
    const twice = [210, 60].map((speed) => run("start:it.covered", { speed }));
    expect(usualOf(twice, "it")).toBeCloseTo(60);
  });

  it("keeps the speed of code apart from the one of words", () => {
    const words = run("test:60s", { speed: 200 });
    const first = usualOf([words], "it", "stop:it.code.rust.symbols.1");
    expect(first).toBeLessThan(200);
    const code = run("stop:it.code.rust.symbols.1", { speed: 90 });
    expect(usualOf([words, code], "it", "code:python")).toBe(90);
    expect(usualOf([words, code], "it", "stop:it.terminal.files.1")).toBe(first);
    expect(usualOf([words, code], "it", "stop:it.typing.thousand.1")).toBe(200);
    const path = branchPathOf(COURSE, branch("it.code.rust"), [words, code], []);
    expect(path?.usual).toBe(90);
    expect(path?.stopsOf(path.unit)[0]?.stars).toBe(2);
  });
});

describe("branches", () => {
  it("remember each its own place", () => {
    const runs = [run("stop:it.office.messages.challenge"), run("stop:it.tongue.first.1")];
    const office = branchPathOf(COURSE, branch("it.office"), runs, []);
    const tongue = branchPathOf(COURSE, branch("it.tongue"), runs, []);
    expect(office && placeNow(office)).toBe("stop:it.office.notices.1");
    expect(tongue && placeNow(tongue)).toBe("stop:it.tongue.first.2");
    expect(pathOf(COURSE, runs, []).unit.id).toBe("it.fj");
    expect(branchPathOf(COURSE, branch("it.book.pinocchio"), runs, [])).toBeUndefined();
  });
});

describe("places", () => {
  it("lead back to the stop that they come from", () => {
    const { path } = learn(
      COURSE,
      () => ({ accuracy: 70 }),
      [],
      ({ at }) => at === 5,
    );
    for (const { place, stop } of [...path.stopsOf(path.unit), ...statesOf(path, "it.first")])
      expect(findStop(COURSE, place)?.stop).toEqual(stop);
    const [home] = COURSE.sections;
    expect(home && findStop(COURSE, "skip:it.home")).toEqual({
      unit: home?.units.at(-1),
      stop: home && skipOf(home),
    });
    expect(findStop(COURSE, "skip:it.home")?.stop.needed).toBe(90);
    expect(findStop(COURSE, "stop:it.code.rust.dense.challenge")?.unit.names.en).toBe(
      "Complex code",
    );
    expect(findStop(COURSE, "stop:it.fj.99")).toBeUndefined();
  });
});

it("is quick with 5,000 runs", () => {
  const places = COURSE.units.flatMap(({ stops }) => stops.map(({ id }) => `stop:${id}`));
  const runs = Array.from({ length: 5000 }, (_, index) =>
    run(places[index % places.length] ?? "", { speed: 80 + (index % 90) }),
  );
  // The quickest of many, and a limit ten times above it: the machine may be busy with something
  // else. What has to be caught is work that grows with the square of the runs.
  const times = Array.from({ length: 30 }, () => {
    // Another list: what was read once is known.
    const past = [...runs];
    const before = performance.now();
    pathOf(COURSE, past, []);
    return performance.now() - before;
  });
  expect(Math.min(...times)).toBeLessThan(25);
});

it("reads the past once for all the branches, and again when there is more of it", () => {
  let read = 0;
  const runs = Object.assign([run("stop:it.fj.1")], {
    *[Symbol.iterator]() {
      read += 1;
      yield* Array.prototype.values.call(runs);
    },
  });
  const all = () => {
    const path = pathOf(COURSE, runs, []);
    for (const one of COURSE.branches) branchPathOf(COURSE, one, runs, []);
    return path;
  };
  expect(all().at).toBe(1);
  expect(read).toBe(1);
  runs.push(run("stop:it.fj.2"));
  expect(all().at).toBe(2);
  expect(read).toBe(2);
});

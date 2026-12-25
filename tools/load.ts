/**
 * Puts a server under load: many people who type every day, each with their past. They all open the
 * app within a minute, finish a stop, look at the leaderboards; some come with a new computer and
 * fetch everything. Meanwhile a backup is made, twenty rooms race with eight people each, and
 * somebody erases their key logs.
 *
 *   cargo build --release --package battuta
 *   node tools/load.ts                          3,000 people with thirty days behind them
 *   node tools/load.ts --people 300 --days 365  how large a year is
 *
 * The data goes to `target/load`, and stays there: remove it when you have finished.
 */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { deflateRawSync } from "node:zlib";
import type { RaceTell } from "../web/src/api/generated/RaceTell.ts";
import type { RunRecord } from "../web/src/api/generated/RunRecord.ts";
import type { SyncReply } from "../web/src/api/generated/SyncReply.ts";
import { columnsOf } from "../web/src/engine/log.ts";
import type { Score, Stroke } from "../web/src/model.ts";
import { newId } from "../web/src/state/id.ts";
import { digestOf } from "../web/src/store/digest.ts";

const { values } = parseArgs({
  options: {
    people: { type: "string", default: "3000" },
    days: { type: "string", default: "30" },
    seconds: { type: "string", default: "60" },
    rooms: { type: "string", default: "20" },
    port: { type: "string", default: "8480" },
    server: { type: "string", default: "target/release/battuta" },
  },
});
const [PEOPLE, DAYS, SECONDS, ROOMS] = [
  Number(values.people),
  Number(values.days),
  Number(values.seconds),
  Number(values.rooms),
];
const STOPS_A_DAY = 5;
const DAY = 86_400_000;
const FOLDER = join(import.meta.dirname, "../target/load");
const ADDRESS = `http://127.0.0.1:${values.port}`;
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const between = (from: number, to: number) => from + Math.random() * (to - from);

interface Person {
  readonly id: number;
  readonly cookie: string;
  readonly runs: string[];
  cursor: number;
}

const one = <T>(of: readonly T[]): T => {
  const found = of[Math.floor(Math.random() * of.length)];
  if (found === undefined) throw new Error("nothing to choose from");
  return found;
};

// What they type.

const WORDS = readFileSync(join(import.meta.dirname, "../content/languages/it/words.tsv"), "utf8")
  .split("\n", 1500)
  .map((line) => line.split("\t")[0] ?? "")
  .filter((word) => /^[a-zàèéìòù]+$/u.test(word));

function linesOf(letters: number): string[] {
  const lines = [""];
  for (let count = 0; count < letters;) {
    const word = one(WORDS);
    const line = `${lines.at(-1)} ${word}`.trim();
    if (line.length > 50) lines.push(word);
    else lines[lines.length - 1] = line;
    count += word.length + 1;
  }
  return lines;
}

/** Hands without mistakes, but never twice with the same rhythm. */
function strokesOf(lines: readonly string[], pace: number): Stroke[] {
  let at = 0;
  return Array.from(lines.join(" "), (key, index) => {
    if (index > 0) at += Math.round(pace * between(0.5, 1.7));
    return { key, at, hold: Math.round(between(60, 140)) };
  });
}

function runOf(place: string, at: number, lines: readonly string[], strokes: readonly Stroke[]) {
  const letters = strokes.length;
  const score: Score = {
    version: 1,
    typed: letters,
    right: letters,
    kept: letters,
    time: strokes.at(-1)?.at ?? 0,
  };
  const run = {
    id: newId(at),
    at,
    day: dayOf(at),
    place,
    language: "it",
    layout: "it-windows",
    lines: [...lines],
    glue: " ",
    manner: "flow",
    score,
    grain: 0.1,
    keys: deflateRawSync(JSON.stringify(columnsOf(strokes))).toString("base64"),
  };
  return run satisfies RunRecord;
}

/**
 * Stops as the course has them: up to three minutes, up to 1,200 letters, by slow and by fast people.
 * Writing them is slow, so everybody shares a few hundred.
 */
const STOPS = Array.from({ length: 300 }, () => {
  const speed = between(50, 400);
  const lines = linesOf(Math.min(speed * one([1, 2, 2, 3, 3, 3]), 1200));
  return runOf("stop:it.home.3", Date.now(), lines, strokesOf(lines, 60_000 / speed));
});

// The server.

const env = { BATTUTA_URL: ADDRESS, BATTUTA_LISTEN: ADDRESS.slice(7), BATTUTA_DATA: FOLDER };

const answers = () =>
  fetch(`${ADDRESS}/api/health`).then(
    ({ ok }) => ok,
    () => false,
  );

async function serve() {
  const child = spawn(values.server, { env, stdio: ["ignore", "ignore", "inherit"] });
  process.once("exit", () => child.kill());
  const start = performance.now();
  while (!(await answers())) {
    if (child.exitCode !== null) throw new Error("the server has stopped");
    await wait(20);
  }
  return {
    pid: child.pid ?? 0,
    took: performance.now() - start,
    stop: () =>
      new Promise((resolve) => {
        child.once("exit", resolve);
        child.kill();
      }),
  };
}

// Their past, written day by day into the database, as it would have come.

function fill(): Person[] {
  const database = new DatabaseSync(join(FOLDER, "battuta.db"));
  database.function("run_mark", { deterministic: true }, (id) => digestOf([String(id)]));
  database.exec("PRAGMA synchronous = off; PRAGMA cache_size = -500000; BEGIN");
  const now = Date.now();
  const people = Array.from({ length: PEOPLE }, (_, index): Person => {
    const secret = randomBytes(32).toString("base64url");
    const id = index + 1;
    return { id, cookie: `battuta=${secret}`, runs: [], cursor: 0 };
  });
  const user = database.prepare(
    "INSERT INTO user (id, handle, name, folded, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const session = database.prepare(
    "INSERT INTO session (hash, user, device, created_at, seen_at, expires_at) VALUES (?, ?, '', ?, ?, ?)",
  );
  const setting = database.prepare(
    "INSERT INTO setting (user, key, seq, at, value) VALUES (?, ?, ?, 1, ?)",
  );
  for (const { id, cookie } of people) {
    const [name, role] = [`Person ${id}`, id === 1 ? "owner" : "user"];
    user.run(id, randomBytes(16), name, name.toLowerCase(), role, now);
    const hash = createHash("sha256").update(cookie.slice(8)).digest();
    // Half of them were here today already.
    session.run(hash, id, now, id % 2 ? now : now - DAY, now + 90 * DAY);
    ["language", "layout", "ball"].forEach((key, seq) =>
      setting.run(id, key, seq + 1, JSON.stringify("plain")),
    );
    if (id % 3 === 0) setting.run(id, "boards", 4, "true");
  }
  const insert = database.prepare(
    `INSERT INTO run (user, id, seq, at, day, place, language, layout, body, keys, points, typed, time)
     VALUES (?, ?, ?, ?, ?, ?, 'it', 'it-windows', ?, ?, ?, ?, ?)`,
  );
  const ready = STOPS.map(({ lines, glue, manner, score, grain, keys }) => ({
    score,
    body: JSON.stringify({ lines, glue, manner, score, grain }),
    keys: Buffer.from(keys ?? "", "base64"),
  }));
  for (let day = DAYS; day > 0; day--) {
    for (let turn = 0; turn < STOPS_A_DAY; turn++) {
      for (const person of people) {
        const at = now - day * DAY + turn * 600_000 + person.id;
        const id = newId(at);
        const { score, body, keys } = one(ready);
        const place = `stop:it.home.${turn}`;
        const { right, typed, time } = score;
        insert.run(person.id, id, at, at, dayOf(at), place, body, keys, right, typed, time * 10);
        person.runs.push(id);
        person.cursor = at;
      }
    }
  }
  const clock = database.prepare("UPDATE user SET clock = ? WHERE id = ?");
  for (const person of people) {
    person.cursor ||= 4;
    clock.run(person.cursor, person.id);
  }
  database.exec("COMMIT; PRAGMA optimize");
  database.close();
  return people;
}

// What they ask, and how long it takes: from the moment when they wanted it.

const times = new Map<string, { at: number; took: number }[]>();
const failures = new Map<string, number>();
const start = { at: 0 };

const fail = (what: string) => failures.set(what, (failures.get(what) ?? 0) + 1);

function note(kind: string, from: number): void {
  const list = times.get(kind) ?? [];
  if (list.length === 0) times.set(kind, list);
  list.push({ at: from - start.at, took: performance.now() - from });
}

async function ask<T>(kind: string, person: Person, path: string, body?: object): Promise<T> {
  const from = performance.now();
  const answer = await fetch(`${ADDRESS}/api${path}`, {
    method: body ? "POST" : "GET",
    headers: { cookie: person.cookie, origin: ADDRESS, "content-type": "application/json" },
    ...(body && { body: JSON.stringify(body) }),
  });
  const text = await answer.text();
  note(kind, from);
  if (!answer.ok) throw new Error(`${kind}: ${answer.status} ${text}`);
  const read: T = JSON.parse(text);
  return read;
}

const facts = (person: Person, runs: RunRecord[], events: object[] = []) => ({
  user: person.id,
  cursor: person.cursor,
  latest: person.cursor,
  count: person.runs.length,
  digest: digestOf(person.runs),
  runs,
  events,
  settings: [],
});

async function sync(kind: string, person: Person, runs: RunRecord[], events: object[] = []) {
  const reply = await ask<SyncReply>(kind, person, "/sync", facts(person, runs, events));
  if (reply.again || reply.refused.length > 0) {
    fail(`${kind}: not taken`);
  }
  person.runs.push(...reply.runs.map(({ id }) => id));
  person.cursor = reply.cursor;
}

async function visit(person: Person, index: number): Promise<void> {
  await wait(between(0, SECONDS * 700));
  await ask("open the app", person, "/info");
  await sync("open the app: sync", person, []);
  if (index % 50 === 7) {
    const [other, from] = [{ ...person, runs: [], cursor: 0 }, performance.now()];
    for (let more = true; more;) {
      const reply = await ask<SyncReply>("one page of the past", other, "/sync", facts(other, []));
      other.cursor = reply.cursor;
      more = reply.more;
    }
    note("a new computer, all of it", from);
  }
  for (let turn = 0; turn < 2; turn++) {
    await wait(between(0, SECONDS * 100));
    const at = Date.now();
    await sync("end of a stop", person, [{ ...one(STOPS), id: newId(at), at, day: dayOf(at) }]);
  }
  if (index % 3 === 2) await ask("leaderboards", person, "/boards?language=it");
  if (index % 100 === 11) {
    const at = Date.now();
    const erase = { id: newId(at), at, day: dayOf(at), kind: "erase", data: { before: at } };
    await sync("erase the key logs", person, [], [erase]);
  }
}

/** Eight people, one text. The time is that of a position, from one browser to the other seven. */
async function race(people: readonly Person[]): Promise<void> {
  await wait(SECONDS * 200);
  const host = people[0]!;
  const { code } = await ask<{ code: string }>("a room", host, "/races", { language: "it" });
  const moved = new Map<string, number>();
  const ends: Promise<unknown>[] = [];
  for (const person of people) {
    const pace = between(130, 260);
    const socket = new WebSocket(`${ADDRESS.replace("http", "ws")}/api/races/${code}`, {
      headers: { cookie: person.cookie, origin: ADDRESS },
    });
    const send = (what: object) => socket.send(JSON.stringify(what));
    let me = 0;
    let [lines, typing]: [string[], boolean] = [[], false];
    const type = async () => {
      const at = Date.now();
      const strokes = strokesOf(lines, pace);
      const from = performance.now();
      for (let next = 0; next < strokes.length;) {
        const now = performance.now() - from;
        while (next < strokes.length && strokes[next]!.at <= now) next++;
        moved.set(`${me}.${next}`, performance.now());
        send({ type: "move", at: next });
        await wait(150);
      }
      send({ type: "done", run: runOf(`race:${code}`, at, lines, strokes) });
      moved.set(`${me}.done`, performance.now());
    };
    ends.push(
      new Promise((resolve) => {
        socket.addEventListener("close", ({ code: why }) => {
          if (why !== 1000) fail(`a race: ${why}`);
          resolve(why);
        });
      }),
    );
    socket.addEventListener("message", ({ data }) => {
      const told: RaceTell = JSON.parse(String(data));
      if (told.type === "move") {
        const from = moved.get(`${told.id}.${told.at}`);
        if (from) note("a race: where the others are", from);
      }
      if (told.type === "done") {
        const from = moved.get(`${told.runner.id}.done`);
        if (from && told.runner.id === me) note("a race: my place", from);
      }
      if (told.type === "over") socket.close(1000);
      if (told.type !== "room") return;
      me = told.me;
      lines = told.lines;
      if (told.state === "waiting" && me === told.host && told.runners.length === people.length) {
        send({ type: "start" });
      }
      if (told.state === "running" && !typing) {
        typing = true;
        void type();
      }
    });
    // A room that is not full never starts.
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve);
      socket.addEventListener("error", () => reject(new Error("a race: nobody lets me in")));
    });
  }
  await Promise.all(ends);
}

const size = (name: string) =>
  existsSync(join(FOLDER, name)) ? statSync(join(FOLDER, name)).size / 1e6 : 0;
const megabytes = (bytes: number) => `${Math.round(bytes).toLocaleString("en")} MB`;

function table(title: string, from: number, to: number): void {
  console.log(`\n${title.padEnd(32)}${"asked".padStart(8)}  half under   99 in 100     slowest`);
  for (const [kind, all] of [...times].toSorted(([a], [b]) => a.localeCompare(b))) {
    const list = all.filter(({ at }) => at >= from && at < to).map(({ took }) => took);
    if (list.length === 0) continue;
    list.sort((a, b) => a - b);
    const at = (part: number) => {
      const time = list[Math.min(list.length - 1, Math.floor(part * list.length))] ?? 0;
      return `${time.toFixed(1)} ms`.padStart(12);
    };
    console.log(
      `${kind.padEnd(32)}${String(list.length).padStart(8)}${at(0.5)}${at(0.99)}${at(1)}`,
    );
  }
}

mkdirSync(join(FOLDER, "backup"), { recursive: true });
for (const file of readdirSync(FOLDER, { recursive: true, withFileTypes: true })) {
  if (file.isFile()) rmSync(join(file.parentPath, file.name));
}
await (await serve()).stop();
let from = performance.now();
const people = fill();
const before = size("battuta.db");
console.log(
  `${PEOPLE} people, ${DAYS} days, ${PEOPLE * DAYS * STOPS_A_DAY} runs: ${megabytes(before)}, ` +
    `${((before * 1000) / (PEOPLE * DAYS * STOPS_A_DAY)).toFixed(1)} KB a run, ` +
    `${((before / PEOPLE / DAYS) * 365).toFixed(1)} MB a person a year ` +
    `(written in ${((performance.now() - from) / 1000).toFixed(0)} s)`,
);
const server = await serve();
console.log(`The server is ready after ${server.took.toFixed(0)} ms`);
start.at = performance.now();
from = start.at;
const backup = { from: 0, to: 0 };
async function backUp(): Promise<void> {
  await wait(SECONDS * 400);
  backup.from = performance.now() - start.at;
  await ask("a backup", people[0]!, "/admin/backups", {});
  backup.to = performance.now() - start.at;
}
const rooms = Array.from({ length: ROOMS }, (_, room) => people.slice(room * 8, room * 8 + 8));
const everything = [
  ...people.map(visit),
  ...rooms.filter((room) => room.length === 8).map(race),
  backUp(),
];
// Whoever gets an error stops there, and the others go on.
await Promise.all(everything.map((part) => part.catch((error: Error) => fail(error.message))));
const status = readFileSync(`/proc/${server.pid}/status`, "utf8");
const [, highest = "0"] = /VmHWM:\s+(\d+)/u.exec(status) ?? [];
const ticks = readFileSync(`/proc/${server.pid}/stat`, "utf8").split(" ");
const processor = (Number(ticks[13]) + Number(ticks[14])) / 100;
table("The whole minute", 0, Infinity);
table("During the backup", backup.from, backup.to);
console.log(
  `\n${processor.toFixed(1)} s of processor in ${((performance.now() - from) / 1000).toFixed(0)} s, ` +
    `${megabytes(Number(highest) / 1000)} of memory at most, ` +
    `write-ahead log ${megabytes(size("battuta.db-wal"))}, ` +
    `backup ${megabytes(size(join("backup", readdirSync(join(FOLDER, "backup"))[0] ?? "")))}`,
);
for (const [what, many] of failures) console.log(`FAILED ${many} times: ${what}`);
if (failures.size > 0) process.exitCode = 1;
await server.stop();

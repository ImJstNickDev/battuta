/** What a person can do with their data: take it away, or erase it. */
import { columnsOf } from "../../engine/log";
import type { Event, Exam, Run, Settings, Stroke } from "../../model";

/** The end of a local day, or now if it is not over: what is typed later has to stay. */
export function until(day: string, now: number): number {
  const end = new Date(`${day}T00:00`);
  end.setDate(end.getDate() + 1);
  return Math.min(end.getTime(), now);
}

/** Runs whose key log goes away, among those that still have one. */
export function touched(runs: readonly Run[], events: readonly Event[], before: number): number {
  const gone = Math.max(0, ...events.map(({ kind, data }) => (kind === "erase" ? data.before : 0)));
  return runs.filter(({ at }) => at >= gone && at < before).length;
}

interface Facts {
  readonly runs: readonly Run[];
  readonly events: readonly Event[];
  readonly exams: readonly Exam[];
  readonly settings: Readonly<Settings>;
  readonly texts: readonly { readonly id: string }[];
  strokes(run: string): Promise<readonly Stroke[]>;
  textOf(id: string): Promise<string | undefined>;
}

/** What a guest has, in a shape close to the one of `GET /export`: no server knows about it. */
export async function copyOf(app: Facts): Promise<Blob> {
  const runs: string[] = [];
  // One at a time: there may be thousands.
  for (const run of app.runs) {
    const strokes = await app.strokes(run.id);
    const keys = strokes.length > 0 ? { keys: columnsOf(strokes) } : {};
    runs.push(JSON.stringify({ ...run, ...keys }));
  }
  const texts = await Promise.all(
    app.texts.map(async ({ id }) => ({ id, text: await app.textOf(id) })),
  );
  const { events, exams, settings } = app;
  const head = JSON.stringify({ app: "battuta", format: 1, settings, events, exams, texts });
  return new Blob([head.slice(0, -1), ',"runs":[\n', runs.join(",\n"), "\n]}\n"], {
    type: "application/json",
  });
}

/** What a person can do with their data: take it away, or erase it. */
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
  strokes(run: string): Promise<readonly Stroke[]>;
}

/** What a guest has, in a shape close to the one of `GET /export`: no server knows about it. */
export async function copyOf(app: Facts): Promise<Blob> {
  const runs: string[] = [];
  // One at a time: there may be thousands.
  for (const run of app.runs) {
    const strokes = await app.strokes(run.id);
    const keys = strokes.length > 0 ? { strokes } : {};
    runs.push(JSON.stringify({ ...run, ...keys }));
  }
  const { events, exams, settings } = app;
  const head = JSON.stringify({ app: "battuta", format: 1, settings, events, exams });
  return new Blob([head.slice(0, -1), ',"runs":[\n', runs.join(",\n"), "\n]}\n"], {
    type: "application/json",
  });
}

/** What the browser did while keys were pressed, counted from a trace. */
export interface Counts {
  keys: number;
  /** Times the browser computed positions again. */
  layouts: number;
  /** Elements whose style was computed again, per key press. */
  elementsPerKey: number;
}

interface TraceEvent {
  name: string;
  ph: string;
  ts: number;
  pid: number;
  tid: number;
  args: { data?: { type?: string }; elementCount?: number };
}

export function countWork(trace: Buffer): Counts {
  const { traceEvents }: { traceEvents: TraceEvent[] } = JSON.parse(trace.toString("utf8"));
  const isKey = (event: TraceEvent) =>
    event.name === "EventDispatch" && event.args.data?.type === "keydown";
  const presses = traceEvents.filter(isKey).toSorted((a, b) => a.ts - b.ts);
  const first = presses[0];
  if (!first) return { keys: 0, layouts: 0, elementsPerKey: 0 };
  const during = traceEvents.filter(
    (event) => event.pid === first.pid && event.tid === first.tid && event.ts >= first.ts,
  );
  const styled = during
    .filter((event) => event.name === "UpdateLayoutTree")
    .reduce((sum, event) => sum + (event.args.elementCount ?? 0), 0);
  return {
    keys: presses.length,
    layouts: during.filter((event) => event.name === "Layout").length,
    elementsPerKey: Number((styled / presses.length).toFixed(2)),
  };
}

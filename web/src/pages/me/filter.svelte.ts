/** What the numbers of these pages are about. It stays from one subject to the next. */
import { addDays } from "../../game/calendar";
import type { Run } from "../../model";
import { app } from "../../state/app.svelte";
import type { Kind } from "./kinds";

export const filter = $state<{
  /** Days back from today, or 0 for everything. */
  period: 0 | 30 | 90;
  /** Nothing chosen: the one of the settings. Speeds in two languages, or on two keyboards, are
   * not the same thing: one at a time. */
  language: string;
  layout: string;
  /** Nothing chosen: all of them. */
  kind: Kind | "";
}>({ period: 0, language: "", layout: "", kind: "" });

export interface Chosen {
  readonly language: string;
  readonly layout: string;
  readonly kind: Kind | "";
}

/** For the first page: it has no filter, so nobody would know what it is about. */
export const inUse = (): Chosen => ({
  language: app.settings.language,
  layout: app.settings.layout,
  kind: "",
});

export const chosenNow = (): Chosen => ({
  language: filter.language || app.settings.language,
  layout: filter.layout || app.settings.layout,
  kind: filter.kind,
});

/** Without the kind of text: only a course can tell it. */
export function runsNow({ language, layout }: Chosen, period = 0): readonly Run[] {
  const from = period > 0 ? addDays(app.today, 1 - period) : "";
  return app.runs.filter(
    (run) => run.day >= from && run.language === language && run.layout === layout,
  );
}

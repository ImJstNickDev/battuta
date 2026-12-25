/** The names of the levels, in the form that the person has chosen. */
import type { Settings } from "../model";
import { m } from "../paraglide/messages";

const NAMES: Readonly<Record<string, (inputs: { form: Settings["form"] }) => string>> = {
  novice: m.level_novice,
  apprentice: m.level_apprentice,
  copyist: m.level_copyist,
  scribe: m.level_scribe,
  typist: m.level_typist,
  stenographer: m.level_stenographer,
  virtuoso: m.level_virtuoso,
  master: m.level_master,
};

/** `name` is the key of a `Level`. */
export const levelName = (name: string, form: Settings["form"]): string =>
  NAMES[name]?.({ form }) ?? "";

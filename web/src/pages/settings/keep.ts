import type { Settings } from "../../model";
import { app } from "../../state/app.svelte";

/** The answer to a question about one of the settings: it is kept as soon as it is given. */
export const keep =
  <Key extends keyof Settings>(key: Key) =>
  (value: Settings[Key]) =>
    app.set(key, value);

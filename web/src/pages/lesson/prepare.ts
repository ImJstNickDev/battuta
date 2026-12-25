/** For the pages whose space bar opens a text. */
import { keyboard } from "../../look/keyboard.svelte";
import { JUMP, SEEN } from "../../look/stairs";
import { app } from "../../state/app.svelte";

/** All that a text is made of: as long as these are the same, so is the text. */
export const facts = () => [
  app.runs,
  app.events,
  app.settings,
  app.today,
  JSON.stringify(app.info?.hidden ?? {}),
];

/**
 * In an effect: brings the page of the texts at once, and makes the text when the ball has landed.
 * On a phone nobody types.
 */
export function prepare(place: string | undefined): (() => void) | undefined {
  // When one of them changes, the effect runs again.
  facts();
  if (!place || !keyboard.here) return undefined;
  const parts = Promise.all([import("./ahead"), import("./Lesson.svelte")]);
  // Whatever goes wrong here goes wrong again when it is needed, and is told there.
  const timer = setTimeout(
    () => void parts.then(([{ makeAhead }]) => makeAhead(place)).catch(() => {}),
    SEEN + JUMP,
  );
  parts.catch(() => {});
  return () => clearTimeout(timer);
}

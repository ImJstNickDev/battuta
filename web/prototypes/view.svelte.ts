/** What the prototype is showing. It lives in the address, so a view can be shared. */
import type { Run } from "./data/run";

const CHOICES = {
  direction: ["inks", "lines"],
  screen: ["home", "session", "results"],
  stage: ["first", "twentieth", "finished", "yours"],
  theme: ["auto", "light", "dark"],
  face: ["inconsolata", "anybody"],
} as const;

type View = { -readonly [Name in keyof typeof CHOICES]: (typeof CHOICES)[Name][number] };

function fromAddress(): View {
  const asked = new URLSearchParams(location.hash.slice(1));
  const choose = <Name extends keyof View>(name: Name, fallback: View[Name]): View[Name] =>
    CHOICES[name].find((choice): choice is View[Name] => choice === asked.get(name)) ?? fallback;
  return {
    direction: choose("direction", "inks"),
    screen: choose("screen", "home"),
    stage: choose("stage", "twentieth"),
    theme: choose("theme", "auto"),
    face: choose("face", "inconsolata"),
  };
}

export const view = $state(fromAddress());

class Typed {
  /** The last page really typed in this browser tab. */
  run = $state.raw<Run | null>(null);
}

export const typed = new Typed();

export function toAddress(): string {
  return `#${new URLSearchParams({ ...view })}`;
}

export function readAddress(): void {
  Object.assign(view, fromAddress());
}

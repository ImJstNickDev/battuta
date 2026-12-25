import "../src/engine/surface.css";
import { begin } from "../src/engine/session";
import { characters } from "../src/engine/typing";
import { playKey, prepare } from "../src/look/sounds/player";
import { SURFACES } from "./surfaces";
import { benchText } from "./text";

/** Times of one key press, in milliseconds. */
export interface Sample {
  /** Our own work: from the first listener to the last. */
  work: number;
  /** From the key press to the end of the frame that shows it. */
  painted: number;
}

declare global {
  interface Window {
    samples: Sample[];
  }
}

const parameters = new URLSearchParams(location.search);
const name = parameters.get("surface") ?? "spans";
const Surface = Object.entries(SURFACES).find(([key]) => key === name)?.[1];
const host = document.querySelector<HTMLElement>(".page");
const field = document.querySelector("textarea");
if (!Surface || !host || !field) throw new Error(`no surface called ${name}`);

window.samples = [];
let started = 0;
// The capture phase on the window runs before every other listener, and the
// bubble phase after all of them.
window.addEventListener("keydown", () => (started = performance.now()), { capture: true });
window.addEventListener("keydown", (event) => {
  const work = performance.now() - started;
  requestAnimationFrame(() => {
    // Runs right after this frame is painted.
    const { port1, port2 } = new MessageChannel();
    port1.addEventListener("message", () => {
      window.samples.push({ work, painted: performance.now() - event.timeStamp });
      port1.close();
    });
    port1.start();
    port2.postMessage(null);
  });
});

await document.fonts.ready;
// The voice whose notes last longest: a key has to stay as quick with the sounds on.
const voice = "voice.harp";
await prepare({ keys: voice, mistake: true, end: false });
const text = benchText(Number(parameters.get("length") ?? 300));
begin(field, {
  lines: [text],
  manner: "flow",
  page: new Surface(host, characters(text)),
  fresh: new Set(),
  patience: 900,
  onneed() {},
  onpress: (_did, key, ends) => playKey(voice, key, ends),
  onfinish() {},
});
field.focus();
document.body.dataset["ready"] = "";

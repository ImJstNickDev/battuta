/** A page that listens to the keys as a lesson does, and shows nothing. */
import { begin } from "../src/engine/session";
import type { Surface } from "../src/engine/surface";
import { playKey, prepare } from "../src/look/sounds/player";
import { sample } from "./samples";
import { TEXT } from "./text";

/** Does nothing: what remains is the cost of the browser and of the machine. */
const nothing: Surface = { mark() {}, moveCaret() {}, destroy() {} };

const field = document.querySelector("textarea");
if (!field) throw new Error("no field to type in");

sample();

// The voice whose notes last longest: a key has to stay as quick with the sounds on.
const voice = "voice.harp";
await prepare({ keys: voice, mistake: true, end: false });
begin(field, {
  lines: [TEXT],
  manner: "flow",
  page: nothing,
  fresh: new Set(),
  patience: 900,
  onneed() {},
  onpress: (_did, key, ends) => playKey(voice, key, ends),
  onfinish() {},
});
field.focus();
document.body.dataset["ready"] = "";

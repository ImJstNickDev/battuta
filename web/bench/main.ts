import "../src/engine/surface.css";
import { begin } from "../src/engine/session";
import { characters } from "../src/engine/typing";
import { playKey, prepare } from "../src/look/sounds/player";
import { sample } from "./samples";
import { SURFACES } from "./surfaces";
import { benchText } from "./text";

const parameters = new URLSearchParams(location.search);
const name = parameters.get("surface") ?? "spans";
const Surface = Object.entries(SURFACES).find(([key]) => key === name)?.[1];
const host = document.querySelector<HTMLElement>(".page");
const field = document.querySelector("textarea");
if (!Surface || !host || !field) throw new Error(`no surface called ${name}`);

sample();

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

/** The page of a lesson as it is, with everything that a key press can wake up in it. */
import "../src/look/theme.css";
import { mount } from "svelte";
import { characters } from "../src/engine/typing";
import { loadLayout } from "../src/learn/content";
import { bring } from "../src/look/typefaces";
import { worn } from "../src/look/worn.svelte";
import Typing from "../src/pages/lesson/Typing.svelte";
import { app } from "../src/state/app.svelte";
import { sample } from "./samples";
import { benchText } from "./text";

const parameters = new URLSearchParams(location.search);
const words = benchText(Number(parameters.get("length") ?? 300)).split(" ");
const lines: string[] = [];
for (const word of words) {
  const line = lines.at(-1);
  if (line === undefined || line.length + word.length > 40) lines.push(word);
  else lines[lines.length - 1] = `${line} ${word}`;
}

app.settings = {
  ...app.settings,
  // The voice whose notes last longest: a key has to stay as quick with the sounds on.
  voice: "voice.harp",
  sounds: { keys: true, mistake: true, end: false },
  hands: parameters.has("hands") ? "always" : "new",
};
// What stands in the text while somebody types. By default the ball with the most lines in it.
worn.ball = parameters.get("ball") ?? "ball.wool";
worn.typeface = parameters.get("typeface") ?? "typeface.calligraphy";
await bring(worn.typeface);
const layout = await loadLayout("it-windows");

sample();
mount(Typing, {
  target: document.body,
  props: {
    name: "Bench",
    language: "it",
    ground: "sky",
    lines,
    layout,
    known: new Set(characters(lines.join("\n"))),
    usual: 120,
    intro: "",
    onfinish() {},
    onleave() {},
  },
});
await document.fonts.ready;
// The sounds are made while nobody types yet.
setTimeout(() => (document.body.dataset["ready"] = ""), 500);

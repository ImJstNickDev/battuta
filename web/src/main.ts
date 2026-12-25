import { mount } from "svelte";
import App from "./app/App.svelte";
import { followGround } from "./look/colours";
import { followSpacing } from "./look/spacing";
import { getLocale } from "./paraglide/runtime";

document.documentElement.lang = getLocale();

const target = document.getElementById("app");
if (!target) throw new Error("index.html has no #app element");
mount(App, { target });
followGround(target);
followSpacing();

/** Milliseconds after which nobody is waiting for the first page any more. */
const QUIET = 3000;
addEventListener("load", () => {
  setTimeout(async () => (await import("./app/quiet")).settleDown().catch(console.error), QUIET);
});

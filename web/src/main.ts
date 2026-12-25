import { mount } from "svelte";
import App from "./app/App.svelte";
import { paintAgain } from "./app/theme";
import { getLocale } from "./paraglide/runtime";

document.documentElement.lang = getLocale();
paintAgain();

const target = document.getElementById("app");
if (!target) throw new Error("index.html has no #app element");
mount(App, { target });

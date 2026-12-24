import { mount } from "svelte";
import "./app.css";
import { getLocale } from "./paraglide/runtime";
import App from "./ui/App.svelte";

document.documentElement.lang = getLocale();

const target = document.getElementById("app");
if (!target) throw new Error("index.html has no #app element");
mount(App, { target });

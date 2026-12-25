/** The news about the network. Each is told once, on the first page that has room for it. */
import { m } from "../paraglide/messages";
import { app } from "../state/app.svelte";

type News = "" | "gone" | "back";

/** Milliseconds that a page has to stay open for its news to have been read. */
const READ = 3000;
/** Milliseconds: a network that comes and goes is told once, then only when it stays away. */
const AGAIN = 60_000;

let news = $state<News>("");
let since = 0;
let away = false;
/** Something was typed in the meantime. */
let owed = false;
/** Whoever was told that the server is away is told when it is back. */
let told = false;
let before = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export function theNews(): string {
  // What is wrong stays there for as long as it is so: without the right day nothing else is true.
  const days = Math.abs(app.ahead);
  if (days > 0) return m.app_clock({ way: app.ahead > 0 ? "ahead" : "behind", days });
  if (!app.whole) return m.app_partial();
  if (app.loose) return m.app_loose();
  if (!app.lasting && !app.info?.me && app.runs.length > 0) return m.app_loose_guest();
  return { "": "", gone: m.app_offline(), back: m.app_back() }[news];
}

/** A page with room for the news has opened. What comes back is for when it is closed. */
export function show(): () => void {
  const opened = Date.now();
  return () => {
    if (Date.now() - Math.max(opened, since) >= READ) news = "";
  };
}

function tell(next: News): void {
  if (next === news) return;
  news = next;
  since = Date.now();
}

function leave(): void {
  tell("gone");
  told = before = true;
}

/** The server answers or not, and how many facts it does not have yet. */
export function watch(online: boolean, waiting: number): void {
  if (!online) {
    owed ||= waiting > 0;
    if (away) return;
    away = true;
    // That it is back is not true any more.
    tell("");
    if (before) timer = setTimeout(leave, AGAIN);
    else leave();
  } else if (away && waiting === 0) {
    clearTimeout(timer);
    tell(told && owed ? "back" : "");
    away = owed = told = false;
  }
}

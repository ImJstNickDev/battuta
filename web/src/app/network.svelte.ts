/** The news about the network. Each is told once, on the first page that has room for it. */
import { m } from "../paraglide/messages";

type News = "" | "gone" | "back";

/** Milliseconds that a page has to stay open for its news to have been read. */
const READ = 3000;

let news = $state<News>("");
let since = 0;
let away = false;
/** Something was typed in the meantime. */
let owed = false;

export const theNews = (): string => ({ "": "", gone: m.app_offline(), back: m.app_back() })[news];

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

/** The server answers or not, and how many facts it does not have yet. */
export function watch(online: boolean, waiting: number): void {
  if (!online) {
    if (!away) tell("gone");
    away = true;
    owed ||= waiting > 0;
  } else if (away && waiting === 0) {
    tell(owed ? "back" : "");
    away = owed = false;
  }
}

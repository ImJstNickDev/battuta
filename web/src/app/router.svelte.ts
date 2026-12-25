/** The address says what is on the screen. The History API is enough, and every browser has it. */
import { ROUTES, type Load } from "./routes";

export interface Place {
  /** Its page, or nothing if there is no such address. */
  readonly load: Load | undefined;
  readonly params: Readonly<Record<string, string>>;
  readonly path: string;
}

const PATTERNS = Object.entries(ROUTES).map(([path, load]) => ({
  load,
  shape: new RegExp(`^${path.replaceAll(/:(\w+)/gu, "(?<$1>[^/]+)")}$`, "u"),
}));

/** The page of an address, such as `/type/stop:it.fj.3`. */
export function placeOf(path: string): Place {
  for (const { load, shape } of PATTERNS) {
    const found = shape.exec(path);
    if (!found) continue;
    try {
      const params = Object.fromEntries(
        Object.entries(found.groups ?? {}).map(([name, value]) => [
          name,
          decodeURIComponent(value),
        ]),
      );
      return { load, params, path };
    } catch {
      // A stray `%`: nobody has written this address on purpose.
      break;
    }
  }
  return { load: undefined, params: {}, path };
}

let path = $state(location.pathname);
let down = 0;
let stale = false;

const place = $derived(placeOf(path));

export const here = (): Place => place;

/** Milliseconds after which somebody asks themselves whether the key was heard. */
export const LATE = 300;
/** The address where something is late. */
let late = $state<string>();

/** What comes next takes long: the page on the screen says so. */
export const isComing = (): boolean => late === path;

/** Waits for what the next page needs, while the one before stays. Whoever goes elsewhere does not. */
export async function hold(needed: unknown): Promise<void> {
  const where = path;
  const timer = setTimeout(() => (late = where), LATE);
  try {
    await needed;
  } finally {
    clearTimeout(timer);
    if (late === where) late = undefined;
  }
}

/** Where a page begins: at its top, or where it was left when somebody comes back to it. */
export const startAt = (): number => down;

/** There is a newer app: the next change of page takes it. Nobody loses what they are doing. */
export function renew(): void {
  stale = true;
}

/** Milliseconds after which whoever wanted to leave the app has changed their mind. */
export const STAYS = 3000;
let leaving = false;

/** Firefox and Safari then give up at once what is on its way: a part that fails is not wrong, and
 * reading the page again would hold back whoever is leaving. */
export const isLeaving = (): boolean => leaving;

/** The address, read again from the server: after an update the parts of the old app are gone, and it
 * brings the new ones. Once: the history remembers that it has been tried. */
export function readAgain(): boolean {
  if (history.state?.again) return false;
  history.replaceState({ ...history.state, again: true }, "");
  location.reload();
  return true;
}

/** To another page. `instead` takes the place of this one: going back does not meet it again. */
export function go(to: string, instead = false): void {
  if (to === location.pathname) return;
  if (stale) {
    if (instead) location.replace(to);
    else location.assign(to);
    return;
  }
  if (instead) history.replaceState(null, "", to);
  else {
    history.replaceState({ ...history.state, down: scrollY }, "");
    history.pushState(null, "", to);
  }
  arrive();
}

function arrive(): void {
  down = history.state?.down ?? 0;
  path = location.pathname;
}

/** A link to one of our pages, without the ones that the browser opens in its own way. */
function linkOf(event: Event): HTMLAnchorElement | undefined {
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  if (!link || link.target || link.download || link.origin !== location.origin) return undefined;
  // To a part of the same page.
  if (link.hash && link.pathname === location.pathname) return undefined;
  return link;
}

/** The main button alone: with the others, and with these keys, links open elsewhere. */
const isPlain = (event: MouseEvent): boolean =>
  event.button === 0 && !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey);

/** Starts to follow links and the buttons of the browser. */
export function follow(): () => void {
  const listening = new AbortController();
  const { signal } = listening;
  addEventListener("popstate", arrive, { signal });
  addEventListener(
    "beforeunload",
    () => {
      leaving = true;
      setTimeout(() => (leaving = false), STAYS);
    },
    { signal },
  );
  document.addEventListener(
    "click",
    (event) => {
      if (event.defaultPrevented || !isPlain(event)) return;
      const link = linkOf(event);
      if (!link || !placeOf(link.pathname).load) return;
      event.preventDefault();
      go(link.pathname + link.search + link.hash);
    },
    { signal },
  );
  // The page can change while the hand is pressing. The new one has the same link in the same place,
  // but for the browser it is another, and none was clicked.
  let pressed: HTMLAnchorElement | undefined;
  document.addEventListener("pointerdown", (event) => (pressed = linkOf(event)), { signal });
  document.addEventListener(
    "pointerup",
    (event) => {
      const link = linkOf(event);
      if (pressed?.isConnected === false && pressed.href === link?.href && isPlain(event))
        link.click();
    },
    { signal },
  );
  // The hand takes a tenth of a second to press: the page is on its way before.
  document.addEventListener(
    "pointerover",
    (event) => {
      const link = linkOf(event);
      if (link)
        placeOf(link.pathname)
          .load?.()
          .catch(() => {});
    },
    { signal },
  );
  return () => listening.abort();
}

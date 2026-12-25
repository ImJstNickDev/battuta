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
    const params = Object.fromEntries(
      Object.entries(found.groups ?? {}).map(([name, value]) => [name, decodeURIComponent(value)]),
    );
    return { load, params, path };
  }
  return { load: undefined, params: {}, path };
}

let place = $state.raw(placeOf(location.pathname));

export const here = (): Place => place;

/** To another page. `instead` takes the place of this one: going back does not meet it again. */
export function go(path: string, instead = false): void {
  if (path === location.pathname) return;
  if (instead) history.replaceState(null, "", path);
  else history.pushState(null, "", path);
  arrive();
  scrollTo(0, 0);
}

function arrive(): void {
  place = placeOf(location.pathname);
}

/** Starts to follow links and the buttons of the browser. */
export function follow(): () => void {
  const listening = new AbortController();
  const { signal } = listening;
  addEventListener("popstate", arrive, { signal });
  document.addEventListener(
    "click",
    (event) => {
      // With these keys, links open elsewhere.
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.target || link.download || link.origin !== location.origin) return;
      if (!placeOf(link.pathname).load) return;
      event.preventDefault();
      go(link.pathname);
    },
    { signal },
  );
  return () => listening.abort();
}

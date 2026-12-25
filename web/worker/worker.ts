/**
 * The service worker: it opens the app without a network, and shows the reminders.
 *
 * Every name below `/assets/` has the hash of its file. So the page that arrives decides the
 * version, and parts of two versions never meet: a new worker takes over at once, and the pages
 * that are open go on with their own files, which stay until nobody needs them.
 */
import { type Held, type Request as Asked, type Words, WORDS, WORDS_CACHE } from "./messages";

declare const self: ServiceWorkerGlobalScope;
declare const LIST: Readonly<Record<string, readonly [size: number, needed: 0 | 1 | 2]>>;
/** The files that this version of the page names. */
declare const NAMED: readonly string[];
declare const VERSION: string;

/** By address: the bytes to download, and 2 for what everybody needs, 1 for what the stops ask for. */
const FILES = LIST;
const PAGE = "/";
const MINE = `files-${VERSION}`;
/** An empty cache that says: somebody wants every file. */
const ALL = "all";

/** The server has a newer app: the page kept here would ask for files that are gone. */
let old = false;

self.addEventListener("install", (event) => {
  event.waitUntil(install());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== location.origin || pathname.startsWith("/api/")) {
    return;
  }
  if (request.mode === "navigate") {
    // Files stand here and below `/assets/`: every other address is a page, on the server too.
    if (!/^\/(assets\/|[^/]*\.)/u.test(pathname)) event.respondWith(page(request));
  } else if (pathname in FILES || pathname.startsWith("/assets/")) {
    event.respondWith(file(request, pathname));
  }
});

self.addEventListener("message", (event) => {
  const asked: Asked = event.data;
  const answer = async () => {
    if (asked.kind === "keep") await keep(asked.all);
    else if (asked.kind === "settled") {
      const newer = !((asked.files[0] ?? "") in FILES);
      event.ports[0]?.postMessage(newer);
      if (!newer) await settle(asked.files);
      // Whoever has come needs no reminder any more.
      for (const reminder of await self.registration.getNotifications()) reminder.close();
      return;
    }
    event.ports[0]?.postMessage(await held());
  };
  event.waitUntil(answer());
});

self.addEventListener("push", (event) => {
  event.waitUntil(remind());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openPath());
});

async function install(): Promise<void> {
  const [mine, before, all] = await Promise.all([caches.open(MINE), used(), caches.has(ALL)]);
  const answer = await get(PAGE, { cache: "no-cache" });
  const html = await answer.clone().text();
  // The server was updated again in the meantime. The browser tries another time.
  if (!NAMED.every((name) => html.includes(name))) throw new Error("this page is not mine");
  // This version may be opened without a network: it needs what was used in the last one, and the
  // texts that the last one did not have. Without any of them the last one stays in its place.
  const least = before.size > 0 ? 1 : 2;
  const wanted = Object.entries(FILES).filter(
    ([path, [, needed]]) => all || needed >= least || before.has(nameOf(path)),
  );
  await Promise.all([mine.put(PAGE, answer), ...wanted.map(([path]) => take(path))]);
  await self.skipWaiting();
}

/** The files kept by the versions before this one, without the hash. */
async function used(): Promise<ReadonlySet<string>> {
  const names = await caches.keys();
  const kept = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
  return new Set(kept.flat().map(({ url }) => nameOf(new URL(url).pathname)));
}

const nameOf = (path: string): string => path.replace(/-[\w-]{8}(?=\.\w+$)/u, "");

async function get(path: string, how?: RequestInit): Promise<Response> {
  const answer = await fetch(path, how);
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
  return answer;
}

/** Keeps a file, from an older version if it has not changed. */
async function take(path: string): Promise<void> {
  const mine = await caches.open(MINE);
  if (await mine.match(path)) return;
  // Without a hash the same name may be another file by now.
  const lasting = path.startsWith("/assets/");
  const same = lasting ? await caches.match(path) : undefined;
  await mine.put(path, same ?? (await get(path, { cache: lasting ? "default" : "no-cache" })));
}

async function page(request: Request): Promise<Response> {
  const kept = await (await caches.open(MINE)).match(PAGE);
  if (kept && !old) return kept;
  try {
    return await fetch(request);
  } catch (error) {
    if (kept) return kept;
    throw error;
  }
}

async function file(request: Request, path: string): Promise<Response> {
  const mine = await caches.open(MINE);
  const kept = (await mine.match(path)) ?? (await caches.match(path));
  if (kept) return kept;
  const answer = await fetch(request);
  if (answer.ok && path in FILES) {
    // A full disk must not take the page away.
    await mine.put(path, answer.clone()).catch(() => {});
  }
  if (answer.status === 404) {
    old = true;
    self.registration.update().catch(() => {});
  }
  return answer;
}

async function settle(files: readonly string[]): Promise<void> {
  const wanted = (await caches.has(ALL)) ? Object.keys(FILES) : files;
  await Promise.allSettled(wanted.filter((path) => path in FILES).map(take));
  const { installing, waiting } = self.registration;
  if (installing || waiting || (await self.clients.matchAll()).length > 1) return;
  const names = await caches.keys();
  const useless = names.filter((name) => name.startsWith("files-") && name !== MINE);
  await Promise.all(useless.map((name) => caches.delete(name)));
}

async function keep(all: boolean): Promise<void> {
  if (all) {
    await caches.open(ALL);
    await Promise.allSettled(Object.keys(FILES).map(take));
    return;
  }
  const mine = await caches.open(MINE);
  const spare = Object.entries(FILES).filter(([, [, needed]]) => needed < 2);
  await Promise.all([caches.delete(ALL), ...spare.map(([path]) => mine.delete(path))]);
}

async function held(): Promise<Held> {
  const requests = await (await caches.open(MINE)).keys();
  const kept = new Set(requests.map(({ url }) => new URL(url).pathname));
  const files = Object.entries(FILES);
  const sizeOf = (some: typeof files) => some.reduce((sum, [, [size]]) => sum + size, 0);
  return {
    size: sizeOf(files),
    missing: sizeOf(files.filter(([path]) => !kept.has(path))),
    all: await caches.has(ALL),
  };
}

async function remind(): Promise<void> {
  const kept = await caches.match(WORDS, { cacheName: WORDS_CACHE });
  // Browsers show something of their own when a worker says nothing.
  const words: Words = kept ? await kept.json() : { title: "Battuta", body: "", lang: "" };
  const options: NotificationOptions & { renotify: boolean } = {
    body: words.body,
    lang: words.lang,
    icon: "/icon-192.png",
    badge: "/badge.png",
    // One at a time, even if yesterday's is still there: but it has to be noticed again.
    tag: "reminder",
    renotify: true,
  };
  await self.registration.showNotification(words.title, options);
}

async function openPath(): Promise<void> {
  const pages = await self.clients.matchAll({ type: "window" });
  const [open] = pages.toSorted((a, b) => Number(b.focused) - Number(a.focused));
  if (!open) {
    await self.clients.openWindow(PAGE);
    return;
  }
  await open.focus();
  // Nobody loses what they are typing, nor the race that they are in.
  if (/^\/(type|start|duel|race)\b/u.test(new URL(open.url).pathname)) return;
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a page of ours
  open.postMessage("path");
}

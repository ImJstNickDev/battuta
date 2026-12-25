/** The side of the page that talks to the service worker (`web/worker`). */
import type { Held, Request } from "../../worker/messages";
import { go, renew } from "./router.svelte";

/** Not in the types of TypeScript yet. */
declare const trustedTypes: {
  createPolicy(
    name: string,
    rules: { createScriptURL: () => string },
  ): { createScriptURL(input: string): string };
};

const HOUR = 3_600_000;

const { serviceWorker } = navigator;

/** On plain `http://` there is none. In development it would keep files that change all the time. */
export const canServe = import.meta.env.PROD && "serviceWorker" in navigator;

async function ask<Answer>(request: Request): Promise<Answer> {
  const { active } = await ready();
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.addEventListener("message", ({ data }) => resolve(data), { once: true });
    port1.start();
    active?.postMessage(request, [port2]);
  });
}

/** What this browser keeps of the app. */
export const held = (): Promise<Held> => ask({ kind: "held" });

/** Takes every part of the app, or gives back the room of what this page does not use. */
export async function keep(all: boolean): Promise<Held> {
  // Browsers with a full disk throw away the sites that did not ask. Firefox asks the person.
  if (all) void navigator.storage.persist();
  const result = await ask<Held>({ kind: "keep", all });
  if (all) return result;
  await settle();
  return held();
}

/** Tells the worker what to keep. A newer app waits for the next change of page. */
export async function settle(): Promise<void> {
  const own = Array.from(
    document.querySelectorAll<HTMLScriptElement>("script[src]"),
    ({ src }) => src,
  );
  const used = performance.getEntriesByType("resource").map(({ name }) => name);
  const files = [...own, ...used].map((url) => new URL(url).pathname);
  if (await ask({ kind: "settled", files })) renew();
}

/** The worker, also for a page that needs it before everything is quiet. */
export async function ready(): Promise<ServiceWorkerRegistration> {
  await register();
  return serviceWorker.ready;
}

/**
 * Asked every time: a browser that has the worker answers at once, and one that lost the network
 * half way begins again.
 */
const register = (): Promise<ServiceWorkerRegistration> => serviceWorker.register(address());

const tell = (): void => void settle().catch(console.error);

let listening = false;

export async function serve(): Promise<void> {
  await register();
  if (listening) return;
  listening = true;
  serviceWorker.addEventListener("controllerchange", tell);
  serviceWorker.addEventListener("message", ({ data }) => data === "path" && go("/"));
  // Listening does not start by itself when it begins after the page has loaded.
  serviceWorker.startMessages();
  tell();
  installed();

  // Browsers look for a newer worker when a page opens: some stay open for days.
  let looked = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || Date.now() - looked < HOUR) return;
    looked = Date.now();
    register()
      .then((registration) => registration.update())
      .catch(() => {});
  });
}

/**
 * An app on the screen of a phone must open everywhere, on a train too: it takes every part the
 * first time. Not `appinstalled`, which Safari does not have. After that the settings decide.
 */
function installed(): void {
  const key = "battuta:installed";
  if (!matchMedia("(display-mode: standalone)").matches || localStorage.getItem(key)) return;
  keep(true)
    // Whoever lost the network half way gets the rest the next time.
    .then(({ missing }) => missing > 0 || localStorage.setItem(key, "1"))
    .catch(console.error);
}

let trusted: string | undefined;

/** The security policy lets only this one through, in the browsers that know trusted types. */
function address(): string {
  const worker = "/sw.js";
  if (!("trustedTypes" in globalThis)) return worker;
  const rules = { createScriptURL: () => worker };
  // It can be made only once.
  trusted ??= trustedTypes.createPolicy("battuta-worker", rules).createScriptURL(worker);
  return trusted;
}

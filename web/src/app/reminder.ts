/** One reminder a day at most. The server keeps the hour, and calls at the moments sent from here. */
import type { Moment } from "../api/generated/Moment";
import type { PushInfo } from "../api/generated/PushInfo";
import { getPush, setPush, stopPush } from "../api/client";
import { dayOf } from "../game/calendar";
import { m } from "../paraglide/messages";
import { getLocale } from "../paraglide/runtime";
import { WORDS, WORDS_CACHE, type Words } from "../../worker/messages";
import { canServe, ready } from "./worker";

/**
 * What this browser can do. `home`: on an iPhone only an app on the home screen has reminders.
 * `refused`: the person, or the browser, has said no, and only its settings can change it.
 * `insecure`: on plain `http://` no browser has them.
 */
export type Power = "able" | "home" | "refused" | "insecure" | "none";

/** Whose reminders come to this browser: several people may share it. */
const WHOSE = "battuta-reminder";
/** The server takes no more. */
const MOST = 30;

export function power(): Power {
  if (!isSecureContext) return "insecure";
  if (canServe && "PushManager" in window && "Notification" in window) {
    return Notification.permission === "denied" ? "refused" : "able";
  }
  // An iPad says that it is a Mac, but no Mac can be touched.
  const touched = /iPhone|iPad|Mac/u.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  return touched && !matchMedia("(display-mode: standalone)").matches ? "home" : "none";
}

/** The same hour of the coming days, on the clock of this computer. */
export function momentsFrom(now: Date, time: string): Moment[] {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const moments: Moment[] = [];
  for (let ahead = 0; moments.length < MOST; ahead++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead, hour, minute);
    if (at > now) moments.push({ day: dayOf(at.getTime()), at: at.getTime() });
  }
  return moments;
}

/** The hour at which this browser reminds this person, if it does. */
export const hourOf = ({ time }: PushInfo, me: number): string | undefined =>
  localStorage.getItem(WHOSE) === String(me) ? (time ?? undefined) : undefined;

/**
 * Switches the reminders on, or moves them to another hour. The browser may ask the person, and
 * only in answer to a click: nothing may wait before that.
 */
export async function remindAt(time: string, { key }: PushInfo, me: number): Promise<Power> {
  if ((await Notification.requestPermission()) !== "granted") return power();
  await remind(time, key);
  localStorage.setItem(WHOSE, String(me));
  return "able";
}

export async function stopReminding(): Promise<void> {
  await stopPush({ all: false });
  localStorage.removeItem(WHOSE);
  await (await subscription())?.unsubscribe();
}

/**
 * At every visit, also where there are no reminders: the phone gets them, and somebody types on
 * the computer. The server knows no time zones, and stops when the moments are over.
 */
export async function renewReminder(me: number): Promise<void> {
  const info = await getPush();
  // Never switched on, or switched off from another browser.
  if (!info.time) localStorage.removeItem(WHOSE);
  else if (hourOf(info, me) && canServe && Notification.permission === "granted") {
    await remind(info.time, info.key);
  } else await send(info.time, null);
}

const subscription = async (): Promise<PushSubscription | null> =>
  (await ready()).pushManager.getSubscription();

const send = (time: string, browser: PushSubscription | null): Promise<void> =>
  setPush({ time, subscription: browser, next: momentsFrom(new Date(), time) });

/** Leaves the words here for the worker: only this page knows the language. */
async function remind(time: string, key: string): Promise<void> {
  const words: Words = {
    title: m.reminder_title(),
    body: m.reminder_body(),
    lang: getLocale(),
  };
  await (await caches.open(WORDS_CACHE)).put(WORDS, new Response(JSON.stringify(words)));
  await send(time, await subscribe(key));
}

async function subscribe(key: string): Promise<PushSubscription> {
  const { pushManager } = await ready();
  const options = { userVisibleOnly: true, applicationServerKey: key };
  try {
    return await pushManager.subscribe(options);
  } catch (error) {
    // The server has another key: it was installed again.
    const old = await pushManager.getSubscription();
    if (!old) throw error;
    await old.unsubscribe();
    return pushManager.subscribe(options);
  }
}

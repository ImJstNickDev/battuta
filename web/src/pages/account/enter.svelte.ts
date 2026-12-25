import { getInfo } from "../../api/client";
import type { Me } from "../../api/generated/Me";
import { go } from "../../app/router.svelte";
import { app } from "../../state/app.svelte";
import { passOn } from "../start/progress";

/** Somebody is at the door, and what a guest has typed here is not theirs yet. */
interface Waiting {
  readonly me: Me;
  readonly count: number;
  readonly answer: (mine: boolean) => void;
}

/** The last link for a new password that this browser has told of. */
const TOLD = "battuta:link";

export const door = $state<{
  waiting?: Waiting | undefined;
  /** What whoever went out last has here, because the server never got it. */
  left: number;
  /** There is something to read about the password. */
  link: boolean;
}>({ left: 0, link: false });

/**
 * Somebody is in: the pages get their facts, and those of the guest who was here, unless they say
 * that somebody else has typed them. Whoever goes away without an answer keeps them.
 *
 * Whoever makes a link for a new password could use it before the person does. So a browser that
 * meets one opens their account, once: it stands there. `used`: links that they have just used
 * themselves. True when it has opened that page.
 */
export async function enter(me: Me, used = 0): Promise<boolean> {
  // The secret of the link has done its work.
  history.replaceState(null, "");
  const guest = !app.info?.me;
  const count = guest ? app.runs.length : 0;
  const mine =
    count === 0 || (await new Promise<boolean>((answer) => (door.waiting = { me, count, answer })));
  try {
    // The cookie is here already: a network that goes away now must not ask to sign in again.
    const info = await getInfo().catch(() => app.info && { ...app.info, setup: false, me });
    if (guest) passOn(String(me.id), mine);
    if (info) await app.change(info, !mine);
    else location.assign("/");
  } finally {
    door.waiting = undefined;
    door.left = 0;
  }
  const { reset } = me;
  if (!reset || localStorage.getItem(TOLD) === String(reset.at)) return false;
  localStorage.setItem(TOLD, String(reset.at));
  if (reset.count <= used) return false;
  door.link = true;
  go("/settings/account", true);
  return true;
}

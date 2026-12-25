import { getInfo } from "../../api/client";
import type { Me } from "../../api/generated/Me";
import { app } from "../../state/app.svelte";
import { passOn } from "../start/progress";

/** Somebody is at the door, and what a guest has typed here is not theirs yet. */
interface Waiting {
  readonly me: Me;
  readonly count: number;
  readonly answer: (mine: boolean) => void;
}

export const door = $state<{ waiting?: Waiting | undefined }>({});

/**
 * Somebody is in: the pages get their facts, and those of the guest who was here, unless they say
 * that somebody else has typed them. Whoever goes away without an answer keeps them.
 */
export async function enter(me: Me): Promise<void> {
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
  }
}

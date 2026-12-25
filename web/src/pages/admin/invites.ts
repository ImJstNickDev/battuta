import type { InviteRow } from "../../api/generated/InviteRow";
import { m } from "../../paraglide/messages";
import { namesOf } from "./say";

/** Whether somebody can still come in with it. */
export const isOpen = (
  {
    revoked,
    uses,
    max_uses,
    expires_at,
  }: Pick<InviteRow, "revoked" | "uses" | "max_uses" | "expires_at">,
  now: number,
): boolean => !revoked && expires_at > now && (max_uses === null || uses < max_uses);

/** Whoever has erased their account has still used it, but has no name any more. */
export function cameWith({ joined, uses }: Pick<InviteRow, "joined" | "uses">): string {
  const came = m.admin_invite_joined({ count: uses });
  if (joined.length === 0) return came;
  const names = namesOf(joined);
  return joined.length < uses
    ? `${came}. ${m.admin_invite_left({ names })}`
    : m.admin_log_about({ what: came, subject: names });
}

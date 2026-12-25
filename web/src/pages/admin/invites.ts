import type { InviteRow } from "../../api/generated/InviteRow";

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

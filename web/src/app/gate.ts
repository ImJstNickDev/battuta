/** Who may open what. The server checks again: here it is only about which page to show. */
import type { Info } from "../api/generated/Info";

/** Open to everybody, signed in or not. */
const DOORS = new Set(["/login", "/join", "/reset", "/setup", "/sources", "/privacy"]);

/**
 * The address of the page to show at `path`. Whoever has to sign in finds the question there, and
 * then the page itself: the address does not change. Nothing, when the page is not for them.
 */
export function admitted(
  path: string,
  info: Pick<Info, "setup" | "guests" | "me"> | undefined,
): string | undefined {
  if (import.meta.env.DEV && path.startsWith("/look")) return path;
  // Without an answer nobody knows, and what has been typed here can be read here.
  if (!info) return path;
  if (info.setup) return "/setup";
  const { me } = info;
  if (!me && !info.guests && !DOORS.has(path)) return "/login";
  if (me && path === "/login") return "/";
  if (/^\/admin(\/|$)/u.test(path) && (!me || me.role === "user")) return undefined;
  return path;
}

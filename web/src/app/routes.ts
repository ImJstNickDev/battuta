/** Every page, by its address. Each is a part of its own, loaded when it is opened. */
import type { Component } from "svelte";

export interface PageProps {
  readonly params: Readonly<Record<string, string>>;
}

/** Most of the pages have nothing to read in their address. */
export type Load = () => Promise<{
  default: Component<PageProps> | Component<Record<string, never>>;
  /** What the page would wait for: the one before it stays until this is here too. */
  ready?: (params: PageProps["params"]) => Promise<unknown>;
}>;

export const ROUTES: Readonly<Record<string, Load>> = {
  "/": () => import("../pages/path/Path.svelte"),
  "/path": () => import("../pages/path/Overview.svelte"),
  "/path/:unit": () => import("../pages/path/Path.svelte"),
  "/book/:id": () => import("../pages/path/Contents.svelte"),
  "/branches": () => import("../pages/path/Fork.svelte"),
  // Anything that is typed: `place` is the one of its run.
  "/type/:place": () => import("../pages/lesson/Lesson.svelte"),
  "/start": () => import("../pages/start/Start.svelte"),
  "/ranks": () => import("../pages/ranks/Ranks.svelte"),
  "/ranks/test": () => import("../pages/ranks/Test.svelte"),
  "/rivals": () => import("../pages/rivals/Rivals.svelte"),
  "/rivals/duels": () => import("../pages/rivals/Duels.svelte"),
  "/rivals/race": () => import("../pages/rivals/Races.svelte"),
  "/rivals/boards": () => import("../pages/rivals/Boards.svelte"),
  "/duel/:code": () => import("../pages/rivals/Duel.svelte"),
  "/race/:code": () => import("../pages/rivals/Race.svelte"),
  "/free": () => import("../pages/free/Free.svelte"),
  "/free/covered": () => import("../pages/free/Covered.svelte"),
  // One's own texts: another one, and those that are here.
  "/free/text": () => import("../pages/free/Add.svelte"),
  "/free/text/:id": () => import("../pages/free/OwnText.svelte"),
  "/shop": () => import("../pages/shop/Shop.svelte"),
  "/me": () => import("../pages/me/Me.svelte"),
  "/me/about/:subject": () => import("../pages/me/About.svelte"),
  "/me/:run": () => import("../pages/me/Replay.svelte"),
  "/settings": () => import("../pages/settings/Settings.svelte"),
  "/settings/:part": () => import("../pages/settings/Settings.svelte"),
  "/sources": () => import("../pages/settings/Sources.svelte"),
  "/privacy": () => import("../pages/settings/Privacy.svelte"),
  "/setup": () => import("../pages/account/Setup.svelte"),
  "/login": () => import("../pages/account/Login.svelte"),
  // The secret of the link stands after `#`: it never reaches a server log.
  "/join": () => import("../pages/account/Join.svelte"),
  "/reset": () => import("../pages/account/Reset.svelte"),
  "/admin": () => import("../pages/admin/Admin.svelte"),
  "/admin/:part": () => import("../pages/admin/Admin.svelte"),
  // To look at the parts of `look/` by themselves. A build knows nothing of them.
  ...(import.meta.env.DEV && {
    "/look": () => import("../pages/look/Look.svelte"),
    "/look/hands": () => import("../pages/look/LookAtHands.svelte"),
    "/look/trails": () => import("../pages/look/LookAtTrails.svelte"),
    "/look/balls": () => import("../pages/look/LookAtBalls.svelte"),
    "/look/lesson": () => import("../pages/look/LookAtLesson.svelte"),
    "/look/sounds": () => import("../pages/look/Sounds.svelte"),
    "/look/emblems": () => import("../pages/look/LookAtEmblems.svelte"),
    "/look/colours": () => import("../pages/look/LookAtColours.svelte"),
    "/look/names": () => import("../pages/look/LookAtNames.svelte"),
  }),
};

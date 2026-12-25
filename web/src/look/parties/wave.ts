import { arch, GROWN, part, slow } from "../scene/pieces";
import type { Party } from "./party";

const MOST = 17;
/** How much room a letter takes on the arc, in degrees. */
const roomOf = (letter: string) =>
  /[mw]/iu.test(letter) ? 14.5 : /[ijltfrI.,;:!’' ]/u.test(letter) ? 7.6 : 10.4;

/** The last words that fit. */
function endOf(line: string): string {
  const words = line.trim().split(/\s+/u);
  while (words.length > 1 && words.join(" ").length > MOST) words.shift();
  return words.join(" ").slice(-MOST);
}

export default {
  time: 1500,
  grown: 0.05,
  draw(now, line) {
    const letters = endOf(line).match(/\P{M}\p{M}*/gu) ?? [];
    const rooms = letters.map(roomOf);
    const wide = rooms.reduce((sum, room) => sum + room, 0);
    let past = -wide / 2;
    return letters.map((text, index) => {
      const room = rooms[index] ?? 0;
      const degrees = past + room / 2;
      past += room;
      const share = degrees / wide + 0.5;
      const angle = (degrees * Math.PI) / 180;
      const seat = slow(part(now, 0.12 * share, 0.12 * share + 0.16));
      const up = arch(part(now, 0.24 + 0.42 * share, 0.5 + 0.42 * share));
      const far = GROWN + 74 * seat + 54 * up;
      return {
        x: far * Math.sin(angle),
        y: -GROWN - far * Math.cos(angle),
        w: 48,
        h: 48 * (1 + 0.3 * up),
        turn: degrees,
        fill: up > 0.3 ? "var(--you)" : "var(--ink)",
        text,
        fade: seat > 0.2 ? 1 : 0,
      };
    });
  },
} satisfies Party;

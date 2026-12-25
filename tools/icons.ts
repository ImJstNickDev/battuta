/**
 * Draws the icons of the installed app into `web/public`, all from the same few shapes: the ball
 * on the white step. Run it after a change here: `node tools/icons.ts`.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";

type Point = readonly [x: number, y: number];

interface Shape {
  readonly fill: string;
  readonly path: string;
  readonly covers: (point: Point) => boolean;
}

const SIDE = 512;
/** The slope of every step: DESIGN.md. */
const LEAN = 5 / 12;
/** Samples on each side of a pixel, for smooth edges. */
const FINE = 4;
const PUBLIC = join(import.meta.dirname, "../web/public");

/** A step that stands on the bottom edge. `x` is its left foot. */
function step(fill: string, x: number, width: number, height: number): Shape {
  const [top, out] = [SIDE - height, LEAN * height];
  return {
    fill,
    path: `M${x} ${SIDE}h${width}l${-out} ${-height}h${-width}z`,
    covers: ([left, y]) => {
      const foot = left + LEAN * (SIDE - y);
      return y >= top && foot >= x && foot <= x + width;
    },
  };
}

function ball(fill: string, x: number, y: number, radius: number): Shape {
  const across = 2 * radius;
  return {
    fill,
    path: `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${across} 0a${radius} ${radius} 0 1 0 ${-across} 0z`,
    covers: ([left, top]) => (left - x) ** 2 + (top - y) ** 2 <= radius ** 2,
  };
}

/** Nothing important is outside the circle that every system leaves whole: 80% of the side. */
const picture = (ground: string, done: string, strike: string, you: string): Shape[] => [
  { fill: ground, path: `M0 0h${SIDE}v${SIDE}H0z`, covers: () => true },
  step(done, -48, 240, 120),
  step(strike, 204, 480, 228),
  ball(you, 290, 176, 108),
];

const COLOURS = picture("#f6c8bf", "#1c1016", "#ffffff", "#00606b");
/** Systems paint it in their own colour: only what is solid counts. */
const SOLID = [
  step("#ffffff", -72, 240, 120),
  step("#ffffff", 204, 480, 228),
  ball("#ffffff", 290, 160, 108),
];

const svg = (shapes: readonly Shape[]): string => {
  const paths = shapes.map(({ fill, path }) => `<path fill="${fill}" d="${path}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}">${paths}</svg>\n`;
};

/** Red, green, blue and alpha of a pixel, in one number. */
function colourAt(shapes: readonly Shape[], side: number, column: number, row: number): number {
  const sum = [0, 0, 0, 0];
  for (let sample = 0; sample < FINE * FINE; sample++) {
    const x = column + ((sample % FINE) + 0.5) / FINE;
    const y = row + (Math.floor(sample / FINE) + 0.5) / FINE;
    const point = [(x * SIDE) / side, (y * SIDE) / side] as const;
    const fill = shapes.findLast((shape) => shape.covers(point))?.fill;
    if (!fill) continue;
    const parts = [1, 3, 5].map((at) => Number.parseInt(fill.slice(at, at + 2), 16));
    [...parts, 255].forEach((part, at) => (sum[at] = (sum[at] ?? 0) + part));
  }
  const [red = 0, green = 0, blue = 0, alpha = 0] = sum;
  const solid = Math.max(1, alpha / 255);
  const mean = [red / solid, green / solid, blue / solid, alpha / FINE ** 2].map(Math.round);
  return Buffer.from(mean).readUInt32BE();
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** With a palette: flat colours need no more. */
function png(shapes: readonly Shape[], side: number): Buffer {
  const palette = new Map<number, number>();
  const rows = Buffer.alloc(side * (side + 1));
  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      const colour = colourAt(shapes, side, column, row);
      if (!palette.has(colour)) palette.set(colour, palette.size);
      // Every row begins with a byte that says how it is written.
      rows[row * (side + 1) + column + 1] = palette.get(colour) ?? 0;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header.set([8, 3], 8);
  const colours = [...palette.keys()];
  const alpha = colours.map((colour) => colour & 255);
  return Buffer.concat([
    Buffer.from("\u0089PNG\r\n\u001A\n", "latin1"),
    chunk("IHDR", header),
    chunk("PLTE", Buffer.from(colours.flatMap((one) => [one >>> 24, one >>> 16, one >>> 8]))),
    ...(alpha.every((one) => one === 255) ? [] : [chunk("tRNS", Buffer.from(alpha))]),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const files: Readonly<Record<string, string | Buffer>> = {
  "favicon.svg": svg(COLOURS),
  "icon-192.png": png(COLOURS, 192),
  "icon-512.png": png(COLOURS, 512),
  // Where iPhones look for it.
  "apple-touch-icon.png": png(COLOURS, 180),
  "badge.png": png(SOLID, 192),
};
for (const [name, content] of Object.entries(files)) {
  writeFileSync(join(PUBLIC, name), content);
  console.log(`${String(content.length).padStart(6)} bytes  ${name}`);
}

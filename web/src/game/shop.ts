/** What can be bought with points, and what can only be won. */
import params from "../../../shared/params.json";
import { seasonOf } from "./calendar";
import type { Item, Level, RankState, Slot, Streak, Wallet } from "./types";

type Won = NonNullable<Item["won"]>;

const sell = (slot: Slot, name: string, price: number): Item => ({
  id: `${slot}.${name}`,
  slot,
  price,
});
const season = (slot: Slot, name: string, quarter: number, price: number): Item => ({
  ...sell(slot, name, price),
  quarter,
});
const prize = (slot: Slot, name: string, won: Won): Item => ({ id: `${slot}.${name}`, slot, won });

const atRank = (id: string): Won => ({
  by: "rank",
  rank: params.ranks.findIndex((one) => one.id === id),
});
const daysInARow = (days: number): Won => ({ by: "streak", days });
const atLevel = (number: number): Won => ({ by: "level", level: number });

/**
 * Somebody who begins earns about 600 points in fifteen minutes a day, a good typist 2,500. The
 * comments say what to draw, with the flat leaning shapes of DESIGN.md. Nothing uses the red of a
 * mistake, and nothing that helps to read or to hear is for sale: that belongs in the settings.
 */
export const ITEMS: readonly Item[] = [
  { id: "pause", slot: "pause", price: 1500 },

  // The ball stays a full disc of one size, to be found at once on every ground, light and
  // dark, and on the yellow one too.
  // Slice: yellow rim, paler wedges that meet in the middle.
  sell("ball", "lemon", 300),
  // Coral, with a darker ring inside and four holes that show the ground.
  sell("ball", "button", 700),
  // Acid green, two pale curves that turn their backs to each other.
  sell("ball", "tennis", 1200),
  // Pale blue, with one twisted leaf of petrol and orange across it.
  sell("ball", "marble", 2500),
  // Ink, two thin grooves, orange label with a hole.
  sell("ball", "record", 5000),
  // Lilac with two darker bands, and a flat ring that leans and passes in front.
  sell("ball", "planet", 20_000),
  // Winter: raspberry, three bundles of parallel threads that cross.
  season("ball", "wool", 1, 3000),
  // Spring: orange, ink head and middle line, six ink dots.
  season("ball", "ladybird", 2, 3000),
  // Summer: coral flesh, a thin pale line, green rind, ink seeds.
  season("ball", "melon", 3, 3000),
  // Autumn: orange, three darker ribs, short green stalk.
  season("ball", "pumpkin", 4, 3000),
  // Pale cream, three craters of different sizes.
  prize("ball", "moon", daysInARow(60)),
  // Yellow, with twelve small triangles around it that turn when it lands.
  prize("ball", "sun", atRank("prestissimo")),
  // Deep gold, crossed by one wide leaning band of a lighter gold.
  prize("ball", "gold", atLevel(100)),

  // The piece that swings: it hangs or stands on one point, and fits in the same tall box.
  // Thin rod, heavy diamond at the bottom.
  sell("metronome", "pendulum", 500),
  // Wooden spoon, with its bowl up.
  sell("metronome", "spoon", 1000),
  // Long shaft, triangle for the point, two leaning blocks for the feathers.
  sell("metronome", "arrow", 2000),
  // One tall leaning leaf, a thin shaft, two cuts in the edge.
  sell("metronome", "feather", 4000),
  // Old door key: square bow with a square hole, two teeth.
  sell("metronome", "key", 7500),
  // Thin handle, block for the head: it strikes the ground at every beat.
  sell("metronome", "hammer", 18_000),
  // Conductor's baton: long white needle, small drop of cork as its handle.
  prize("metronome", "baton", atRank("moderato")),

  // Five grounds and the one of `.sun`, each with its --later, --done and --hand, for light and
  // dark. Ink on them keeps a contrast of 4.5, and the petrol of --you stays in sight on all.
  // Dusty pastels: rose, sky, sage, violet, straw.
  sell("colours", "chalk", 1200),
  // Cold and milky: strawberry, mint, blueberry, peach, pistachio.
  sell("colours", "sorbet", 4000),
  // Foam, shallow water, lagoon, seaweed, wet sand.
  sell("colours", "sea", 8000),
  // Orange, grapefruit, lime, lemon, mandarin: the brightest set.
  sell("colours", "citrus", 13_000),
  // Moss, fern, bark, mushroom, bilberry.
  sell("colours", "forest", 30_000),
  // Winter: five pale blues and greys with a drop of violet.
  season("colours", "frost", 1, 9000),
  // Spring: grass, poppy, cornflower, daisy, clover.
  season("colours", "meadow", 2, 9000),
  // Summer: apricot, coral, rose, mauve, the first blue of the night.
  season("colours", "sunset", 3, 9000),
  // Autumn: must, rust, ochre, olive, plum.
  season("colours", "vineyard", 4, 9000),
  // Ice green, turquoise, violet, magenta, midnight blue.
  prize("colours", "aurora", daysInARow(100)),

  // Sounds of the keys, in look/sounds/voices.ts: soft, there at once, never the same twice in a row.
  // Two hollow knocks, one higher.
  sell("voice", "wood", 500),
  // A short sine that rises, as a drop in a bowl.
  sell("voice", "drops", 1000),
  // Dry click of a type bar, lower for the space.
  sell("voice", "typewriter", 2000),
  // Beeps of one pitch, longer for the space.
  sell("voice", "telegraph", 3000),
  // Round notes of five tones that go well together, whatever comes next.
  sell("voice", "marimba", 5000),
  // Two or three very short and very high chirps.
  sell("voice", "crickets", 7500),
  // A plucked string that rings under the next one, five tones.
  sell("voice", "harp", 20_000),
  // Small bells, high, with a long and quiet tail.
  prize("voice", "bells", daysInARow(30)),
  // Three square waves an octave apart, short and full.
  prize("voice", "organ", atRank("andante")),

  // What the ball leaves behind, or how it jumps. Always over within the time of a jump.
  // A flat band as wide as half the ball, along the curve, that shortens from its end.
  sell("trail", "ribbon", 800),
  // Three copies of the ball that follow it, each paler.
  sell("trail", "echo", 2000),
  // A jump: two low hops, then a high one.
  sell("trail", "kangaroo", 3500),
  // A jump: the curve makes one full loop at its top.
  sell("trail", "loop", 6000),
  // A jump: up at once, then slowly down below a striped half disc.
  sell("trail", "parachute", 18_000),
  // Winter: five flakes, each of three crossed bars, that fall from the curve.
  season("trail", "snow", 1, 4000),
  // Spring: pink leaning petals that turn while they fall.
  season("trail", "petals", 2, 4000),
  // Summer: leaning drops that leave the landing place on both sides.
  season("trail", "splash", 3, 4000),
  // Autumn: orange and brown leaves, two triangles each, that swing down.
  season("trail", "leaves", 4, 4000),
  // Small leaning feet, left and right, on the steps behind.
  prize("trail", "footprints", daysInARow(7)),
  // Three long triangles behind the ball, the middle one longer.
  prize("trail", "comet", atRank("vivace")),

  // At the end of a stop, about one second, then everything is still. No confetti.
  // Two leaning curtains open from the middle, and the ball stands there.
  sell("party", "curtain", 1000),
  // The letters of the last line rise one after the other, as people in a stadium.
  sell("party", "wave", 2500),
  // Seven leaning blocks fall one on the other, the ball pushes the first.
  sell("party", "dominoes", 5000),
  // Leaning blades open behind the ball from one point.
  sell("party", "fan", 9000),
  // The ball and two smaller ones go round in the air.
  sell("party", "juggler", 30_000),
  // Winter: the ball lands on two larger white ones, and gets an orange nose.
  season("party", "snowman", 1, 6000),
  // Spring: a stalk grows, five leaning petals open around the ball.
  season("party", "bloom", 2, 6000),
  // Summer: the ball dives in a band of water, two flat splashes, and comes up again.
  season("party", "dive", 3, 6000),
  // Autumn: four paper lanterns rise at different heights, with a light square inside.
  season("party", "lanterns", 4, 6000),
  // Three bursts of straight thin bars, one after the other.
  prize("party", "fireworks", atLevel(21)),

  // Typefaces for the text to type: free ones, with every accent of the languages, loaded when worn.
  // A sans serif with round ends.
  sell("typeface", "round", 1500),
  // A calm serif made for novels.
  sell("typeface", "book", 3000),
  // The monospace of the code branch.
  sell("typeface", "code", 5000),
  // A sturdy slab serif.
  sell("typeface", "newspaper", 8000),
  // The upright letters that children learn to write.
  sell("typeface", "school", 12_000),
  // Narrow, tall and bold.
  sell("typeface", "poster", 17_000),
  // Letters made of squares, still easy to tell apart.
  sell("typeface", "pixel", 35_000),
  // An italic written with a broad pen.
  prize("typeface", "calligraphy", atLevel(36)),

  // Words beside the name. None says whether it is a woman or a man.
  sell("title", "head", 300),
  sell("title", "fingers", 700),
  sell("title", "owl", 1500),
  sell("title", "touch", 3000),
  sell("title", "pinkie", 6000),
  sell("title", "semicolon", 10_000),
  sell("title", "whirlwind", 25_000),
  prize("title", "month", daysInARow(30)),
  prize("title", "year", daysInARow(365)),
  prize("title", "wind", atRank("presto")),

  // What stands behind the name in a leaderboard: one leaning band, quiet enough to read over it.
  // Large dots in three rows, cut by the edges.
  sell("plate", "dots", 800),
  // Two rows of leaning squares, as a finish flag.
  sell("plate", "checks", 2000),
  // Rows of half discs, each row shifted by half.
  sell("plate", "scales", 4000),
  // White keys side by side, with shorter ink keys in twos and threes.
  sell("plate", "piano", 7000),
  // Square tiles with a quarter disc in every corner, two colours.
  sell("plate", "majolica", 13_000),
  // Petrol and orange diamonds, a border, fringes at both ends, and an edge that waves.
  sell("plate", "carpet", 50_000),
  // Two branches of leaning leaves that open from the middle.
  prize("plate", "laurel", atRank("allegro")),
];

const isOut = ({ quarter }: Item, today: string) =>
  quarter !== undefined && !seasonOf(today).id.endsWith(`-${quarter}`);

/** What is on sale today: the looks of a season come back every year. */
export const onSale = (today: string): readonly Item[] =>
  ITEMS.filter((item) => item.price !== undefined && !isOut(item, today));

/** Why something cannot be bought now, or nothing when it can. */
export type Obstacle =
  /** Bought or won already. */
  | "owned"
  /** It can only be won. */
  | "prize"
  /** It is for sale in another quarter. */
  | "season"
  /** There are three pauses put aside already. */
  | "full"
  /** Not enough points. */
  | "points";

export function obstacleTo(
  item: Item,
  wallet: Wallet,
  { pauses }: Streak,
  today: string,
): Obstacle | undefined {
  if (wallet.owned.has(item.id)) return "owned";
  if (item.price === undefined) return "prize";
  if (isOut(item, today)) return "season";
  if (item.slot === "pause" && pauses >= params.streak.pauses) return "full";
  return item.price > wallet.balance ? "points" : undefined;
}

/** The things won so far. Once won, they stay. */
export function winsOf(level: Level, streak: Streak, ranks: readonly RankState[]): Set<string> {
  const best = Math.max(
    -1,
    ...ranks.flatMap(({ standing, past }) => [
      standing?.rank ?? -1,
      ...past.map((one) => one.standing.rank),
    ]),
  );
  const reached = (won: Won) => {
    if (won.by === "rank") return best >= won.rank;
    return won.by === "streak" ? streak.longest >= won.days : level.number >= won.level;
  };
  return new Set(ITEMS.flatMap(({ id, won }) => (won && reached(won) ? [id] : [])));
}

/** Plays the sounds. They are made beforehand: a key only starts one that is ready. */
import { made, RATE, type Samples } from "./synth";
import { mistake, type Phrase, phrase, STEP, STRIKE, type Voice, VOICES, walk } from "./voices";

export type Volume = "low" | "middle" | "high";

/** Each step is 6 dB. */
const VOLUMES: Readonly<Record<Volume, number>> = { low: 0.25, middle: 0.5, high: 1 };
/** Nobody strikes twice with the same strength. */
const STRENGTHS = [0.84, 0.88, 0.92, 0.96, 1];
/** Milliseconds without a sound before the speakers are left alone. */
const QUIET = 10_000;
/** Milliseconds that a sound may wait for the speakers to wake up. A key heard later disturbs. */
const LATE = { key: 90, other: 1000 };

function buffer(samples: Samples): AudioBuffer {
  const sound = new AudioBuffer({ length: samples.length, sampleRate: RATE });
  sound.getChannelData(0).set(samples);
  return sound;
}

/* The sounds. */

interface Ready {
  readonly letters: AudioBuffer[];
  readonly spaces: AudioBuffer[];
  line?: AudioBuffer;
  readonly loose: number;
  /** All of them are there. */
  whole?: Promise<void>;
}

const voices = new Map<string, Ready>();
const phrases = new Map<Phrase, AudioBuffer>();
let wrong: AudioBuffer | undefined;

/** The keys pressed meanwhile come first. */
const breathe = () => new Promise((resolve) => setTimeout(resolve));

async function make({ letters, spaces, line, seconds }: Voice, ready: Ready): Promise<void> {
  const add = async (draw: Voice["letters"][number]) => {
    const sound = buffer(made(seconds, STRIKE, draw));
    await breathe();
    return sound;
  };
  for (const draw of spaces) ready.spaces.push(await add(draw));
  for (const draw of letters) ready.letters.push(await add(draw));
  if (line) ready.line = buffer(made(1.1, STRIKE, line));
}

/** The sounds of a voice: those that are ready can be heard while the others are made. */
function voiceOf(name: string): Ready {
  let ready = voices.get(name);
  if (!ready) {
    const voice = VOICES[name] ?? VOICES["plain"]!;
    ready = { letters: [], spaces: [], loose: voice.loose };
    voices.set(name, ready);
    ready.whole = make(voice, ready);
  }
  return ready;
}

function phraseOf(name: Phrase): AudioBuffer {
  const sound = phrases.get(name) ?? buffer(phrase(name));
  phrases.set(name, sound);
  return sound;
}

/* The speakers. */

interface Speakers {
  readonly context: AudioContext;
  /** Everything goes through it: it is the volume. */
  readonly output: GainNode;
  /** One for each strength of a strike. */
  readonly hands: readonly GainNode[];
}

let speakers: Speakers | undefined;
let volume: Volume = "middle";
let lastAt = 0;
let resting: ReturnType<typeof setTimeout> | undefined;

function open(): Speakers {
  const context = new AudioContext({ latencyHint: "interactive" });
  const output = new GainNode(context, { gain: VOLUMES[volume] });
  output.connect(context.destination);
  const hands = STRENGTHS.map((gain) => new GainNode(context, { gain }));
  for (const hand of hands) hand.connect(output);
  return { context, output, hands };
}

function rest(): void {
  const left = QUIET - (performance.now() - lastAt);
  resting = left > 0 ? setTimeout(rest, left) : undefined;
  if (left <= 0) void speakers?.context.suspend();
}

/** Opens the speakers, or wakes them up, then uses them unless it is too late. */
function play(use: (speakers: Speakers) => void, late: number): void {
  const asked = performance.now();
  // They are still running for a moment after they were told to stop.
  const awake = resting !== undefined;
  lastAt = asked;
  resting ??= setTimeout(rest, QUIET);
  const now = (speakers ??= open());
  if (awake && now.context.state === "running") {
    use(now);
    return;
  }
  now.context.resume().then(
    () => performance.now() - asked < late && use(now),
    // Nothing to hear with: silence is not an error.
    () => {},
  );
}

function start(
  { context }: Speakers,
  into: AudioNode,
  sound: AudioBuffer | undefined,
  { after = 0, loose = 0 } = {},
): void {
  if (!sound) return;
  const playbackRate = 1 + (2 * Math.random() - 1) * loose;
  const source = new AudioBufferSourceNode(context, { buffer: sound, playbackRate });
  source.connect(into);
  source.start(after && context.currentTime + after);
}

/* What the app calls. */

const STARS = ["one", "two", "three"] as const;

export interface Wanted {
  /** Name of the voice of the keys, when they make a sound. */
  readonly keys?: string | undefined;
  readonly mistake: boolean;
  readonly end: boolean;
}

/** Makes what is wanted, so that nothing has to be made while somebody types. */
export async function prepare({ keys, mistake: slips, end }: Wanted): Promise<void> {
  // To open the speakers takes longer than a key may. Browsers let them sound from the first press.
  play(() => {}, 0);
  if (slips) wrong ??= buffer(mistake());
  if (keys) await voiceOf(keys).whole;
  if (!end) return;
  for (const name of [...STARS, "level", "rank"] as const) {
    phraseOf(name);
    await breathe();
  }
}

export function setVolume(next: Volume): void {
  volume = next;
  if (speakers) speakers.output.gain.value = VOLUMES[next];
}

const nextLetter = walk();
let spaces = 0;

function strike(voice: Ready, character: string, ends: boolean): AudioBuffer | undefined {
  if (ends && voice.line) return voice.line;
  return character === " " || character === "\n"
    ? voice.spaces[spaces++ % voice.spaces.length]
    : voice.letters[nextLetter(voice.letters.length)];
}

/** A key goes down. `ends`: with it, a line is over. */
export function playKey(name: string, character: string, ends: boolean): void {
  play((now) => {
    const voice = voiceOf(name);
    const hand = now.hands[Math.floor(Math.random() * now.hands.length)]!;
    start(now, hand, strike(voice, character, ends), voice);
  }, LATE.key);
}

/** `asked`: somebody wants to hear it, and waits for it. */
export function playMistake(asked = false): void {
  play(
    (now) => start(now, now.output, (wrong ??= buffer(mistake())), { loose: 0.02 }),
    asked ? LATE.other : LATE.key,
  );
}

export interface End {
  /** Stars won, from 0 to 3. */
  readonly stars: number;
  /** A new level, or a new rank, came with it, one step after the ball has landed. */
  readonly level?: boolean;
  readonly rank?: boolean;
  /** Milliseconds to the first star. The others follow, 360 ms one from the other. */
  readonly wait?: number;
}

let ending: GainNode | undefined;
let ends = 0;

/** The page has changed: what is left of its end is not for the next one. */
export function stopEnd(): void {
  ends += 1;
  fade(ending);
}

export function playEnd({ stars, level = false, rank = false, wait = 0 }: End): void {
  const won = STARS[stars - 1];
  const more = rank ? "rank" : level ? "level" : undefined;
  const first = performance.now() + wait;
  stopEnd();
  const mine = ends;
  play((now) => {
    if (mine !== ends) return;
    ending = new GainNode(now.context);
    ending.connect(now.output);
    // The stars on the screen have not waited for the speakers.
    const after = Math.max(0, first - performance.now()) / 1000;
    if (won) start(now, ending, phraseOf(won), { after });
    const later = won ? STEP * (stars + 1) : 0;
    if (more) start(now, ending, phraseOf(more), { after: after + later });
  }, LATE.other);
}

const SAMPLE = "batti la barra.";
let trial: GainNode | undefined;
let trials = 0;

/** A few milliseconds, so that nothing clicks. */
function fade(knob: GainNode | undefined): void {
  if (speakers) knob?.gain.setTargetAtTime(0, speakers.context.currentTime, 0.008);
}

/** How a voice sounds under a quick hand: about two seconds. A new one takes its place. */
export async function playSample(name: string): Promise<void> {
  const mine = ++trials;
  const voice = voiceOf(name);
  fade(trial);
  trial = undefined;
  await voice.whole;
  play((now) => {
    // Another one was asked for while this was being made.
    if (mine !== trials) return;
    trial = new GainNode(now.context);
    trial.connect(now.output);
    let after = 0.02;
    for (const [index, character] of Array.from(SAMPLE).entries()) {
      start(now, trial, strike(voice, character, index === SAMPLE.length - 1), {
        after,
        loose: voice.loose,
      });
      after += 0.11 + 0.05 * Math.random();
    }
  }, LATE.other);
}

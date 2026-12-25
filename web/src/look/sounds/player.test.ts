import { beforeEach, expect, test, vi } from "vitest";

/** Milliseconds that the speakers take to wake up. */
let slow = 0;
let started: number[] = [];
let opened: Speakers[] = [];
/** The sounds that somebody still wants to hear. */
let faded: Knob[] = [];

class Speakers {
  state: AudioContextState = "suspended";
  currentTime = 0;
  destination = {};
  constructor() {
    opened.push(this);
  }
  resume(): Promise<void> {
    return new Promise((resolve) =>
      setTimeout(() => {
        this.state = "running";
        resolve();
      }, slow),
    );
  }
  suspend(): Promise<void> {
    setTimeout(() => (this.state = "suspended"), 3);
    return Promise.resolve();
  }
}

class Knob {
  gain = { value: 1, setTargetAtTime: () => void faded.push(this) };
  connect(): void {}
  disconnect(): void {}
}

class Source {
  connect(): void {}
  start(at: number): void {
    started.push(at);
  }
}

class Sound {
  readonly #samples: Float32Array;
  constructor({ length }: { length: number }) {
    this.#samples = new Float32Array(length);
  }
  getChannelData(): Float32Array {
    return this.#samples;
  }
}

async function ready() {
  const player = await import("./player");
  const making = player.prepare({ keys: "plain", mistake: true, end: false });
  await vi.advanceTimersByTimeAsync(1000);
  await making;
  return player;
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", Speakers);
  vi.stubGlobal("GainNode", Knob);
  vi.stubGlobal("AudioBufferSourceNode", Source);
  vi.stubGlobal("AudioBuffer", Sound);
  slow = 5;
  started = [];
  opened = [];
  faded = [];
});

test("a key sounds in the same moment", async () => {
  const { playKey } = await ready();
  playKey("plain", "a", false);
  expect(started).toEqual([0]);
});

test("the speakers sleep when nobody types, and wake up with the next key", async () => {
  const { playKey } = await ready();
  await vi.advanceTimersByTimeAsync(6000);
  playKey("plain", "a", false);
  await vi.advanceTimersByTimeAsync(6000);
  expect(opened[0]?.state).toBe("running");
  await vi.advanceTimersByTimeAsync(5000);
  expect(opened[0]?.state).toBe("suspended");

  playKey("plain", "b", false);
  await vi.advanceTimersByTimeAsync(20);
  expect(started).toHaveLength(2);
});

test("a key pressed while they fall asleep is heard", async () => {
  const { playKey } = await ready();
  // One second has gone by, and ten are the limit.
  await vi.advanceTimersByTimeAsync(9001);
  expect(opened[0]?.state).toBe("running");
  playKey("plain", "a", false);
  await vi.advanceTimersByTimeAsync(20);
  expect(opened[0]?.state).toBe("running");
  expect(started).toHaveLength(1);
});

test("the notes stay with the stars when the speakers are late", async () => {
  const { playEnd } = await ready();
  await vi.advanceTimersByTimeAsync(12_000);
  slow = 200;
  playEnd({ stars: 1, wait: 560 });
  await vi.advanceTimersByTimeAsync(300);
  expect(started).toEqual([0.36]);
});

test("a new level or a new rank sounds one jump after the last star", async () => {
  const { playEnd } = await ready();
  playEnd({ stars: 3, level: true, wait: 360 });
  expect(started[0]).toBeCloseTo(0.36);
  expect(started[1]).toBeCloseTo(0.36 + 4 * 0.36);
  playEnd({ stars: 0, rank: true });
  expect(started.slice(2)).toEqual([0]);
});

test("whoever leaves the page takes no sound along, also when the speakers were asleep", async () => {
  const { playEnd, stopEnd } = await ready();
  playEnd({ stars: 3, wait: 500 });
  stopEnd();
  expect(faded).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(12_000);
  started = [];
  slow = 100;
  playEnd({ stars: 3 });
  stopEnd();
  await vi.advanceTimersByTimeAsync(500);
  expect(started).toEqual([]);
});

test("of many voices tried in a hurry, only the last one plays", async () => {
  const { playSample } = await ready();
  void playSample("voice.harp");
  void playSample("plain");
  await vi.advanceTimersByTimeAsync(1000);
  expect(started).toHaveLength(15);
  void playSample("voice.harp");
  expect(faded).toHaveLength(1);
});

test("keys that waited too long for the speakers do not sound all together", async () => {
  const { playKey, playEnd } = await ready();
  await vi.advanceTimersByTimeAsync(12_000);
  slow = 400;
  for (const key of "abc") playKey("plain", key, false);
  await vi.advanceTimersByTimeAsync(500);
  expect(started).toHaveLength(0);

  await vi.advanceTimersByTimeAsync(12_000);
  playEnd({ stars: 2 });
  await vi.advanceTimersByTimeAsync(500);
  expect(started).toHaveLength(1);
});

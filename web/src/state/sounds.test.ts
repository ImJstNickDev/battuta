import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { DEFAULTS } from "../model";

const player = vi.hoisted(() => ({
  loaded: 0,
  setVolume: vi.fn(),
  prepare: vi.fn(),
  playKey: vi.fn(),
  playMistake: vi.fn(),
  playEnd: vi.fn(),
  stopEnd: vi.fn(),
  playSample: vi.fn(),
}));
let broken = false;

/** The page of somebody who has switched these on. */
async function pageWith(sounds: Partial<typeof DEFAULTS.sounds>) {
  const { app } = await import("./app.svelte");
  app.settings = { ...DEFAULTS, volume: "low", sounds: { ...DEFAULTS.sounds, ...sounds } };
  return import("./sounds");
}

// The first import compiles the app: on a busy machine that alone takes longer than a test may.
beforeAll(() => import("./app.svelte"), 60_000);

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  player.loaded = 0;
  broken = false;
  vi.stubGlobal("AudioContext", vi.fn());
  vi.doMock("../look/sounds/player", () => {
    if (broken) throw new Error("no network");
    player.loaded += 1;
    return player;
  });
});

test("silence costs nothing", async () => {
  const { prepareSounds, soundKey, soundEnd } = await pageWith({});
  await prepareSounds();
  soundKey("a");
  await soundEnd({ stars: 3 });
  expect(player.loaded).toBe(0);
});

test("whoever has left the page does not hear its end, even when the sounds come late", async () => {
  const { soundEnd, soundOver } = await pageWith({ end: true });
  const late = soundEnd({ stars: 3 });
  soundOver();
  await late;
  expect(player.playEnd).not.toHaveBeenCalled();
  await soundEnd({ stars: 1 });
  expect(player.playEnd).toHaveBeenCalledOnce();
  soundOver();
  expect(player.stopEnd).toHaveBeenCalledOnce();
});

test("a mistake sounds like a key when only the keys are on", async () => {
  const keys = await pageWith({ keys: true });
  await keys.prepareSounds();
  expect(player.setVolume).toHaveBeenCalledWith("low");
  keys.soundKey("a", true);
  expect(player.playKey).toHaveBeenCalledWith("plain", "a", false);
  await keys.soundEnd({ stars: 3 });
  expect(player.playEnd).not.toHaveBeenCalled();

  const both = await pageWith({ keys: true, mistake: true });
  both.soundKey("b", true);
  expect(player.playMistake).toHaveBeenCalledOnce();
  expect(player.playKey).toHaveBeenCalledOnce();
});

test.each(["the network", "Web Audio"])(
  "without %s everything goes on, in silence",
  async (what) => {
    if (what === "the network") broken = true;
    else vi.unstubAllGlobals();
    const { prepareSounds, soundKey, soundEnd, soundTry } = await pageWith({
      keys: true,
      end: true,
    });
    await prepareSounds();
    soundKey("a");
    await soundEnd({ stars: 1 });
    await soundTry("mistake");
    expect(player.playEnd).not.toHaveBeenCalled();
  },
);

/**
 * What the person wears, bought or won in the shop. `App` fills it from the settings, and every
 * drawing reads it by itself. A drawing also takes a prop with another look: the shop shows what is
 * not worn yet, leaderboards and races show the looks of the others.
 */
import { DEFAULTS, type Settings } from "../model";

export type Looks = Pick<
  Settings,
  "ball" | "metronome" | "colours" | "voice" | "trail" | "party" | "typeface" | "title" | "plate"
>;

export const looksOf = (settings: Settings): Looks => ({
  ball: settings.ball,
  metronome: settings.metronome,
  colours: settings.colours,
  voice: settings.voice,
  trail: settings.trail,
  party: settings.party,
  typeface: settings.typeface,
  title: settings.title,
  plate: settings.plate,
});

/** Ids of the shop, such as `ball.lemon`, or `plain` for what everybody has. */
export const worn: Looks = $state(looksOf(DEFAULTS));

/** What somebody tries on, over what they wear. The settings know nothing of it: only the shop
 * fills it, and empties it when it closes. */
export const tried: Partial<Looks> = $state({});

import { m } from "../../paraglide/messages";

/** The parts of the settings: what changes most often comes first. */
export const PARTS = {
  type: { href: "/settings", name: m.settings_part_type },
  play: { href: "/settings/play", name: m.settings_part_play },
  look: { href: "/settings/look", name: m.settings_part_look },
  account: { href: "/settings/account", name: m.settings_part_account },
  data: { href: "/settings/data", name: m.settings_part_data },
} as const;

export type PartName = keyof typeof PARTS;

import { m } from "../../paraglide/messages";

/** The parts of the administration, in the order in which they are needed. */
export const PARTS = {
  invites: { href: "/admin", name: m.admin_part_invites },
  people: { href: "/admin/people", name: m.admin_part_people },
  sentences: { href: "/admin/sentences", name: m.admin_part_sentences },
  installation: { href: "/admin/installation", name: m.admin_part_installation },
  backups: { href: "/admin/backups", name: m.admin_part_backups },
  log: { href: "/admin/log", name: m.admin_part_log },
} as const;

export type PartName = keyof typeof PARTS;

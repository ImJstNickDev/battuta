/** What the audit of the server says, in words. */
import type { AuditRow } from "../../api/generated/AuditRow";
import { m } from "../../paraglide/messages";

type Say = (inputs: { actor: string; subject: string }) => string;

/** One for each of `ACTIONS` in `server/src/admin/mod.rs`. */
export const ACTIONS: Readonly<Record<string, Say>> = {
  made_admin: m.admin_log_made_admin,
  made_user: m.admin_log_made_user,
  user_suspended: m.admin_log_user_suspended,
  user_restored: m.admin_log_user_restored,
  user_unlisted: m.admin_log_user_unlisted,
  user_listed: m.admin_log_user_listed,
  user_erased: m.admin_log_user_erased,
  reset_link: m.admin_log_reset_link,
  invite_user: m.admin_log_invite_user,
  invite_admin: m.admin_log_invite_admin,
  invite_revoked: m.admin_log_invite_revoked,
  guests_on: m.admin_log_guests_on,
  guests_off: m.admin_log_guests_off,
  boards_on: m.admin_log_boards_on,
  boards_off: m.admin_log_boards_off,
  language: m.admin_log_language,
  password: m.admin_log_password,
  contact: m.admin_log_contact,
  sentence_hidden: m.admin_log_sentence_hidden,
  sentence_shown: m.admin_log_sentence_shown,
  backup_made: m.admin_log_backup_made,
  backup_downloaded: m.admin_log_backup_downloaded,
  backup_restored: m.admin_log_backup_restored,
  setup: m.admin_log_setup,
  join: m.admin_log_join,
  renamed: m.admin_log_renamed,
  reset: m.admin_log_reset,
  leave: m.admin_log_leave,
};

/** Their words do not hold the subject: it stands after them, when there is one. */
const APART = /^(?:invite_|sentence_|backup_|contact$)/u;

/** A letter and a story are known by their first words. */
export const beginningOf = (text: string): string =>
  text.length > 100 ? `${/^.{0,80}(?=\s)/su.exec(text)?.[0].replaceAll("\n", " ")}…` : text;

/** The language and the code of a sentence that somebody has hidden or brought back. */
export function sentenceIn({ action, subject }: AuditRow): readonly [string, string] | undefined {
  if (!action.startsWith("sentence_")) return undefined;
  const [language = "", code = ""] = subject.split(" ");
  return [language, code];
}

/** `subject` is what the row is about, as people read it. */
export function said(row: AuditRow, subject: string): string {
  const { action } = row;
  // A command signs as `$ battuta backup`: nobody has such a name.
  const actor = row.actor.startsWith("$") ? m.admin_log_server() : row.actor;
  // The server is newer than this page: better its own word than a hole.
  const what = ACTIONS[action]?.({ actor, subject }) ?? `${actor}: ${action}`;
  return subject && (APART.test(action) || !ACTIONS[action])
    ? m.admin_log_about({ what, subject })
    : what;
}

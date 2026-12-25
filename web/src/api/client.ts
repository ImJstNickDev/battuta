/** One function for each request of the API: docs/architecture.md says what they do. */
import type { AuditRow } from "./generated/AuditRow";
import type { BackupRow } from "./generated/BackupRow";
import type { Backups } from "./generated/Backups";
import type { Boards } from "./generated/Boards";
import type { Duel } from "./generated/Duel";
import type { DuelRequest } from "./generated/DuelRequest";
import type { DuelRow } from "./generated/DuelRow";
import type { ErrorCode } from "./generated/ErrorCode";
import type { ExamPaper } from "./generated/ExamPaper";
import type { ExamRecord } from "./generated/ExamRecord";
import type { ExamRequest } from "./generated/ExamRequest";
import type { HiddenChange } from "./generated/HiddenChange";
import type { Info } from "./generated/Info";
import type { InviteRequest } from "./generated/InviteRequest";
import type { InviteRow } from "./generated/InviteRow";
import type { JoinRequest } from "./generated/JoinRequest";
import type { LeaveRequest } from "./generated/LeaveRequest";
import type { Link } from "./generated/Link";
import type { LoginRequest } from "./generated/LoginRequest";
import type { Me } from "./generated/Me";
import type { NameRequest } from "./generated/NameRequest";
import type { PasskeyAnswer } from "./generated/PasskeyAnswer";
import type { PasskeyQuestion } from "./generated/PasskeyQuestion";
import type { PasskeyRequest } from "./generated/PasskeyRequest";
import type { PasskeyRow } from "./generated/PasskeyRow";
import type { PasswordRequest } from "./generated/PasswordRequest";
import type { Platform } from "./generated/Platform";
import type { PushInfo } from "./generated/PushInfo";
import type { RaceCode } from "./generated/RaceCode";
import type { RaceRequest } from "./generated/RaceRequest";
import type { Reminder } from "./generated/Reminder";
import type { ResetRequest } from "./generated/ResetRequest";
import type { RunKeys } from "./generated/RunKeys";
import type { RunRecord } from "./generated/RunRecord";
import type { SessionRow } from "./generated/SessionRow";
import type { SetupRequest } from "./generated/SetupRequest";
import type { SyncReply } from "./generated/SyncReply";
import type { SyncRequest } from "./generated/SyncRequest";
import type { TokenInfo } from "./generated/TokenInfo";
import type { TokenRequest } from "./generated/TokenRequest";
import type { UserChange } from "./generated/UserChange";
import type { UserRow } from "./generated/UserRow";

/** `offline` is ours: no network, or something in between that is not the server. */
export type Problem = ErrorCode | "offline";

export class ApiError extends Error {
  readonly code: Problem;
  /** Seconds to wait before trying again, when the server says so. */
  readonly wait: number | undefined;

  constructor(code: Problem, wait?: number) {
    super(code);
    this.name = "ApiError";
    this.code = code;
    this.wait = wait;
  }
}

/** Milliseconds after which silence means that there is no network. */
const PATIENCE = 30_000;

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function ask<Answer = void>(
  method: Method,
  path: string,
  body?: unknown,
  keepalive = false,
): Promise<Answer> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`/api${path}`, {
      method,
      keepalive,
      signal: AbortSignal.timeout(PATIENCE),
      // The server wants it on every request that changes something, with a body or without.
      ...(method === "GET" ? {} : { headers: { "content-type": "application/json" } }),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    text = await response.text();
  } catch {
    throw new ApiError("offline");
  }
  // A proxy without its server, or the page of a hotel that wants a password. But a proxy may also
  // take less at once than the server does, and then it helps to send less.
  const stranger: Problem = response.status === 413 ? "too_large" : "offline";
  let answer;
  try {
    answer = text ? JSON.parse(text) : undefined;
  } catch {
    throw new ApiError(stranger);
  }
  if (response.ok) return answer;
  const { error = stranger, wait }: { error?: Problem; wait?: number } = answer ?? {};
  throw new ApiError(error, wait);
}

const at = (id: string | number): string => encodeURIComponent(id);

const INFO = "battuta-info";

/** Remembered, for the starts without the server. */
export async function getInfo(): Promise<Info> {
  const info = await ask<Info>("GET", "/info");
  rememberInfo(info);
  return info;
}

export function rememberInfo(info: Info): void {
  try {
    localStorage.setItem(INFO, JSON.stringify(info));
  } catch {
    // The next start without the server will be the one of a guest.
  }
}

export function rememberedInfo(): Info | undefined {
  try {
    const info: Info | null = JSON.parse(localStorage.getItem(INFO) ?? "null");
    return info ?? undefined;
  } catch {
    return undefined;
  }
}

// Coming in, and going out. Who comes in still has to ask for `getInfo`.
export const setup = (body: SetupRequest) => ask<Me>("POST", "/setup", body);
export const login = (body: LoginRequest) => ask<Me>("POST", "/login", body);
export const logout = () => ask("POST", "/logout");
export const readToken = (body: TokenRequest) => ask<TokenInfo>("POST", "/token", body);
export const join = (body: JoinRequest) => ask<Me>("POST", "/join", body);
export const resetPassword = (body: ResetRequest) => ask("POST", "/reset", body);
export const askPasskeyLogin = () => ask<PasskeyQuestion>("POST", "/passkeys/login");
export const answerPasskeyLogin = (id: string, body: PasskeyAnswer) =>
  ask<Me>("POST", `/passkeys/login/${at(id)}`, body);

// One's own account.
/** Answers with the name as the server keeps it. */
export const rename = (body: NameRequest) => ask<string>("POST", "/name", body);
export const changePassword = (body: PasswordRequest) => ask("POST", "/password", body);
export const getSessions = () => ask<SessionRow[]>("GET", "/sessions");
export const endSession = (id: string) => ask("DELETE", `/sessions/${at(id)}`);
export const leave = (body: LeaveRequest) => ask("POST", "/leave", body);
export const getPasskeys = () => ask<PasskeyRow[]>("GET", "/passkeys");
export const askNewPasskey = (body: PasskeyRequest) =>
  ask<PasskeyQuestion>("POST", "/passkeys", body);
export const answerNewPasskey = (id: string, body: PasskeyAnswer) =>
  ask<PasskeyRow>("POST", `/passkeys/${at(id)}`, body);
export const removePasskey = (id: string) => ask("DELETE", `/passkeys/${at(id)}`);
/** A file: the address of a link with `download`. */
export const EXPORT = "/api/export";

// Facts.
export const sync = (body: SyncRequest, keepalive = false) =>
  ask<SyncReply>("POST", "/sync", body, keepalive);
export const getRunKeys = (run: string) => ask<RunKeys>("GET", `/runs/${at(run)}/keys`);
export const askExam = (body: ExamRequest) => ask<ExamPaper>("POST", "/exams", body);
export const handInExam = (id: string, body: RunRecord) =>
  ask<ExamRecord>("POST", `/exams/${at(id)}`, body);

// The others.
/** The day is the local one: without it, the week and the season are those of Greenwich. */
export const getBoards = (language: string, day?: string) =>
  ask<Boards>("GET", `/boards?language=${at(language)}${day ? `&day=${at(day)}` : ""}`);
export const getDuels = () => ask<DuelRow[]>("GET", "/duels");
export const makeDuel = (body: DuelRequest) => ask<DuelRow>("POST", "/duels", body);
export const getDuel = (code: string) => ask<Duel>("GET", `/duels/${at(code)}`);
export const answerDuel = (code: string, body: RunRecord) =>
  ask<DuelRow>("POST", `/duels/${at(code)}`, body);
export const makeRace = (body: RaceRequest) => ask<RaceCode>("POST", "/races", body);
/** What it carries: `RaceSend` one way, `RaceTell` the other. */
export const openRace = (code: string) => new WebSocket(`/api/races/${at(code)}`);

// Reminders.
export const getPush = () => ask<PushInfo>("GET", "/push");
export const setPush = (body: Reminder) => ask("POST", "/push", body);
/** On this browser, or on all browsers of the person. */
export const stopPush = (body: { all: boolean }) => ask("DELETE", "/push", body);

// Administration.
export const getUsers = () => ask<UserRow[]>("GET", "/admin/users");
export const changeUser = (id: number, body: UserChange) =>
  ask<UserRow>("PATCH", `/admin/users/${at(id)}`, body);
export const removeUser = (id: number) => ask("DELETE", `/admin/users/${at(id)}`);
export const makeResetLink = (id: number) => ask<Link>("POST", `/admin/users/${at(id)}/reset`);
export const getInvites = () => ask<InviteRow[]>("GET", "/admin/invites");
export const makeInvite = (body: InviteRequest) => ask<Link>("POST", "/admin/invites", body);
export const revokeInvite = (id: number) => ask("DELETE", `/admin/invites/${at(id)}`);
export const getPlatform = () => ask<Platform>("GET", "/admin/platform");
export const changePlatform = (body: Platform) => ask<Platform>("PATCH", "/admin/platform", body);
export const hideSentence = (body: HiddenChange) => ask("POST", "/admin/hidden", body);
export const getAudit = (before?: number) =>
  ask<AuditRow[]>("GET", `/admin/audit${before === undefined ? "" : `?before=${before}`}`);
export const getBackups = () => ask<Backups>("GET", "/admin/backups");
export const makeBackup = () => ask<BackupRow>("POST", "/admin/backups");
export const backupAddress = (name: string) => `/api/admin/backups/${at(name)}`;

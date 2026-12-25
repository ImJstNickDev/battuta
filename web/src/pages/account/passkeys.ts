/**
 * Passkeys, between the server and the browser. The browser has functions for this, but not the
 * oldest ones that we support, and the managers of passwords do not always imitate them.
 */
import { ApiError } from "../../api/client";
import type { PasskeyQuestion } from "../../api/generated/PasskeyQuestion";

/** Why the browser has no answer. */
export type Refusal = "cancelled" | "already";

export class PasskeyError extends Error {
  readonly code: Refusal;

  constructor(code: Refusal) {
    super(code);
    this.name = "PasskeyError";
    this.code = code;
  }
}

export function toBytes(text: string): Uint8Array<ArrayBuffer> {
  const plain = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(plain, (letter) => letter.charCodeAt(0));
}

export function toText(bytes: ArrayBuffer): string {
  const plain = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(plain).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

interface Known {
  readonly id: string;
  readonly type: "public-key";
}

/** The part of the question that holds bytes. */
interface Asked {
  readonly challenge: string;
  readonly user?: { readonly id: string; readonly name: string; readonly displayName: string };
  readonly allowCredentials?: readonly Known[];
  readonly excludeCredentials?: readonly Known[];
}

type Options = PublicKeyCredentialCreationOptions & PublicKeyCredentialRequestOptions;

/** The options are the server's own words, and it alone knows whether they create or ask. */
function read({ options }: PasskeyQuestion): Options {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const { publicKey: asked } = options as { publicKey: Asked };
  const known = (list: readonly Known[] = []) =>
    list.map((one) => ({ ...one, id: toBytes(one.id) }));
  const told = {
    ...asked,
    challenge: toBytes(asked.challenge),
    ...(asked.user && { user: { ...asked.user, id: toBytes(asked.user.id) } }),
    allowCredentials: known(asked.allowCredentials),
    excludeCredentials: known(asked.excludeCredentials),
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return told as unknown as Options;
}

function write(credential: Credential | null): object {
  // Not `instanceof`: managers of passwords also answer with objects of their own.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const { id, rawId, type, response } = (credential ?? {}) as PublicKeyCredential;
  if (!response) throw new PasskeyError("cancelled");
  const parts = [
    "clientDataJSON",
    "attestationObject",
    "authenticatorData",
    "signature",
    "userHandle",
  ];
  const given = parts.flatMap((part) => {
    const bytes: ArrayBuffer | null | undefined = Reflect.get(response, part);
    return bytes ? [[part, toText(bytes)]] : [];
  });
  return { id, rawId: toText(rawId), type, response: Object.fromEntries(given) };
}

/** People change their mind, and the browser does not say it in another way. */
function understood(error: unknown): unknown {
  if (error instanceof ApiError || !(error instanceof DOMException)) return error;
  if (error.name === "InvalidStateError") return new PasskeyError("already");
  return error.name === "AbortError" ? error : new PasskeyError("cancelled");
}

/** The answer to a question to sign in. With `quietly`, the browser offers it inside the field. */
export async function answerWith(
  question: PasskeyQuestion,
  quietly?: AbortSignal,
): Promise<object> {
  const publicKey = read(question);
  const how = quietly ? { mediation: "conditional" as const, signal: quietly } : {};
  try {
    return write(await navigator.credentials.get({ publicKey, ...how }));
  } catch (error) {
    throw understood(error);
  }
}

export async function create(question: PasskeyQuestion): Promise<object> {
  const publicKey = read(question);
  try {
    return write(await navigator.credentials.create({ publicKey }));
  } catch (error) {
    throw understood(error);
  }
}

/** Not without HTTPS: then the browser does not have them at all. */
export const hasPasskeys = (): boolean => "PublicKeyCredential" in globalThis;

export const offersInside = async (): Promise<boolean> =>
  hasPasskeys() && (await PublicKeyCredential.isConditionalMediationAvailable?.());

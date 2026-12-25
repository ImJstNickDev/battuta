/** What pages ask the worker for, and what it answers. */

export type Request =
  /**
   * The page has nothing left to load. `files` are the ones that it has used: on a first visit
   * they came before the worker. The first is its script. The answer says whether the worker is
   * of another version than the page.
   */
  | { readonly kind: "settled"; readonly files: readonly string[] }
  /** The answer to both is `Held`. */
  | { readonly kind: "held" }
  /** Keeps every file of the app, or only the ones that everybody needs. */
  | { readonly kind: "keep"; readonly all: boolean };

export interface Held {
  /** Bytes to download, for all the files of the app and for the ones not kept yet. */
  readonly size: number;
  readonly missing: number;
  /** Somebody asked for all of them: new versions bring all of them too. */
  readonly all: boolean;
}

/** The words of a reminder: only pages know the language of whoever reads them. */
export interface Words {
  readonly title: string;
  readonly body: string;
  readonly lang: string;
}

/** Where a page leaves them for the worker. Nothing is ever asked at this address. */
export const WORDS = "/reminder.json";
export const WORDS_CACHE = "words";

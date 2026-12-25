import { ApiError, getInfo } from "../../api/client";
import { m } from "../../paraglide/messages";
import { app } from "../../state/app.svelte";

function said(error: unknown): string {
  if (!(error instanceof ApiError)) {
    // A part of the app that could not be downloaded, or a mistake of ours.
    console.error(error);
    return m.admin_wrong();
  }
  switch (error.code) {
    case "offline":
      return m.admin_wrong_offline();
    case "forbidden":
      return m.admin_wrong_forbidden();
    case "not_found":
      return m.admin_wrong_gone();
    case "given_password":
      return m.admin_wrong_given();
    case "full":
      return m.admin_wrong_full();
    case "too_many_requests":
      return m.admin_wrong_wait({ count: error.wait ?? 60 });
    case "internal":
      return m.admin_wrong_internal();
    default:
      return m.admin_wrong();
  }
}

/** A question to the server, one at a time, and what to say when it goes wrong. */
export class Asking {
  busy = $state(false);
  wrong = $state("");

  /** False when it has gone wrong: `wrong` says why. */
  async ask(question: () => Promise<unknown>): Promise<boolean> {
    this.busy = true;
    this.wrong = "";
    try {
      await question();
      return true;
    } catch (error) {
      this.wrong = said(error);
      // Suspended, signed out elsewhere, or no longer an administrator: this page has to close.
      if (error instanceof ApiError && ["unauthorized", "forbidden"].includes(error.code))
        void look();
      return false;
    } finally {
      this.busy = false;
    }
  }
}

async function look(): Promise<void> {
  const info = await getInfo().catch(() => undefined);
  if (info && (info.me?.id !== app.info?.me?.id || info.me?.role !== app.info?.me?.role))
    await app.change(info);
}

import { REAUTH } from "@flump/copy/accountData";
import { useState } from "react";
import type { ReauthResult } from "../../auth/session";
import { useSession } from "../../auth/SessionProvider";

/** What to say when signing in again did not work. Null when it did, or when it was closed. */
export function signInAgainProblem(result: ReauthResult): string | null {
  switch (result) {
    case "differentAccount":
      return REAUTH.differentAccount;
    case "failed":
      return REAUTH.failed;
    case "offline":
      return REAUTH.offline;
    case "unavailable":
      return REAUTH.unavailable;
    case "confirmed":
    case "cancelled":
      // A closed browser changes nothing, whatever message shows included.
      return null;
  }
}

/**
 * "Sign in again" in place, for a step the server refused because the last sign-in is too old. It
 * does nothing else: the person makes the choice again themselves.
 */
export function useSignInAgain() {
  const app = useSession();
  const [pending, setPending] = useState(false);
  /** Null when nothing was asked: signed out, or already asking. */
  async function signInAgain(): Promise<ReauthResult | null> {
    if (!app || pending) {
      return null;
    }
    setPending(true);
    try {
      return await app.session.reauthenticate();
    } catch {
      return "failed";
    } finally {
      setPending(false);
    }
  }
  return { pending, signInAgain };
}

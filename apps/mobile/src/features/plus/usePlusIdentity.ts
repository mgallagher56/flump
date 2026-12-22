/**
 * Keeps RevenueCat's app user id in step with the Flump session: `logIn` with the Flump user id
 * once signed in, `logOut` once nobody is. Mounted once, in the root data layer. A no-op in a build
 * without a RevenueCat key.
 */
import { useEffect, useRef } from "react";
import { readClaims } from "../../auth/claims";
import type { SessionState } from "../../auth/sessionMachine";
import { plusPurchases } from "./plusPurchases";
import type { PlusPurchases } from "./plusPurchases";

/**
 * States in which the account is erased, or may be: a session refused at launch can mean the account
 * was deleted on another device. RevenueCat forgets the user and any id it saved.
 */
const FORGET_STATES: ReadonlySet<SessionState["status"]> = new Set([
  "sessionEnded",
  "accountDeleted",
  // The account is erased and only the sign-in is left to remove.
  "deletionPending",
]);

/**
 * The Flump user id: the access token's `sub`, the same id the backend reads from the verified
 * token. Read without checking the signature, which the backend does on every call.
 */
export function flumpUserIdFromToken(accessToken: string | null): string | null {
  const sub = accessToken ? readClaims(accessToken)?.sub : undefined;
  return typeof sub === "string" && sub.length > 0 ? sub : null;
}

/** What the identity sync needs of `PlusPurchases`. */
type PlusIdentity = Pick<PlusPurchases, "isAvailable" | "logIn" | "logOut">;

export function usePlusIdentity(
  status: SessionState["status"] | undefined,
  getAccessToken: (() => string | null) | undefined,
  plus: PlusIdentity = plusPurchases,
): void {
  /** Whether this run of the app has had a session, so signing out ends one. */
  const hadSession = useRef(false);
  useEffect(() => {
    if (status !== undefined && status !== "loading" && status !== "signedOut") {
      hadSession.current = true;
    }
    if (!plus.isAvailable() || status === undefined) {
      return;
    }
    if (status === "signedIn") {
      const userId = flumpUserIdFromToken(getAccessToken?.() ?? null);
      if (userId) {
        // A failed logIn leaves the phone anonymous for now: purchase() and restorePurchases()
        // try it again first, and refuse only if it still fails.
        plus.logIn(userId).catch(() => {});
      }
      return;
    }
    if (FORGET_STATES.has(status)) {
      void plus.logOut({ forgetSaved: true });
    } else if (status === "signedOut") {
      // Opened signed out: nothing to forget, so the SDK is not started.
      void plus.logOut({ forgetSaved: hadSession.current });
      hadSession.current = false;
    }
  }, [status, getAccessToken, plus]);
}

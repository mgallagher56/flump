/**
 * Keeps RevenueCat's app user id in step with the Flump session: `logIn` with the Flump user id
 * once signed in, `logOut` once nobody is. Mounted once, in the root data layer. A no-op in a build
 * without a RevenueCat key.
 */
import { useEffect } from "react";
import { readClaims } from "../../auth/claims";
import type { SessionState } from "../../auth/sessionMachine";
import { plusPurchases } from "./plusPurchases";
import type { PlusPurchases } from "./plusPurchases";

/** States in which nobody's data is on the phone: RevenueCat forgets the user. */
const SIGNED_OUT_STATES: ReadonlySet<SessionState["status"]> = new Set([
  "signedOut",
  "sessionEnded",
]);

/** The account is erased (in `deletionPending` only the sign-in is left to remove). */
const ERASED_STATES: ReadonlySet<SessionState["status"]> = new Set([
  "accountDeleted",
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
  useEffect(() => {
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
    if (ERASED_STATES.has(status)) {
      void plus.logOut({ erased: true });
      return;
    }
    if (SIGNED_OUT_STATES.has(status)) {
      void plus.logOut();
    }
  }, [status, getAccessToken, plus]);
}

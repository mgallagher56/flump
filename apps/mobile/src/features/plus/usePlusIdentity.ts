/**
 * Tells `plusPurchases` who is signed in: the Flump user id once signed in, nobody once signed out.
 * RevenueCat hears of the id only once the person asks to see the plans or restore purchases
 * (`plusPurchases.ts`). Mounted once, in the root data layer. A no-op in a build without a
 * RevenueCat key.
 */
import { useEffect } from "react";
import { readClaims } from "../../auth/claims";
import type { SessionState } from "../../auth/sessionMachine";
import { plusPurchases } from "./plusPurchases";
import type { PlusPurchases } from "./plusPurchases";

/** States with nobody signed in on this phone, or whose account is erased or may be. */
const NOBODY_STATES: ReadonlySet<SessionState["status"]> = new Set([
  "signedOut",
  // Refused at launch, which can mean the account was deleted on another device.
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
type PlusIdentity = Pick<PlusPurchases, "isAvailable" | "signIn" | "signOut">;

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
        void plus.signIn(userId);
      }
    } else if (NOBODY_STATES.has(status)) {
      void plus.signOut();
    }
  }, [status, getAccessToken, plus]);
}

/**
 * "Delete your financial data" (E12 S15, plan 9.10i): `POST /v1/user-profile/reset-financial-data`
 * with the typed phrase, as web's `resetFinancialData`. The backend checks the phrase and a recent
 * sign-in (`auth_time` within 15 minutes), deletes every financial row and the profile's figures,
 * and keeps the sign-in and the terms agreement. Its answer holds the reset profile
 * (`onboardingCompleted: false`), so the app can return to setup without another read.
 *
 * The client passed in is built with `DELETE_TIMEOUT_MS` (`authDeps.ts`): deleting every row can
 * take longer than an ordinary write, as for the account deletion.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import { RESET_FINANCIAL_DATA_CONFIRMATION, ResetFinancialDataResponse } from "@flump/api-contract";
import { BUSINESS_HAS_PEOPLE_CODE } from "./deleteAccount";
import { AppProfile } from "./profile";

/**
 * The answer read loosely, its profile as the app reads every profile: a field a newer backend adds
 * is ignored, so a reset that landed is never reported as failed.
 */
const ResetAnswer = ResetFinancialDataResponse.pick({ success: true })
  .extend({ profile: AppProfile })
  .loose();

const RECENT_LOGIN_REQUIRED_CODE = "recent_login_required";

/**
 * `reset`: every financial row gone, with the reset profile. `recentLoginRequired`: 403, sign in
 * again first. `noAnswer`: no answer in time or the connection dropped, so whether it landed is
 * unknown. `failed`: anything else; web shows every other failure the same way.
 */
export type ResetFinancialDataOutcome =
  | { status: "reset"; profile: AppProfile }
  | { status: "recentLoginRequired" }
  | { status: "businessHasPeople" }
  | { status: "noAnswer" }
  | { status: "failed" };

export function createResetFinancialData(
  client: ApiClient,
  /**
   * Runs once the reset landed, to clear what the phone kept of the data (the receipt files in the
   * cache folder); the reset is reported whatever it does.
   */
  afterReset?: () => Promise<void>,
): () => Promise<ResetFinancialDataOutcome> {
  return async () => {
    try {
      const result = await client.request("/user-profile/reset-financial-data", {
        method: "POST",
        body: { confirmation: RESET_FINANCIAL_DATA_CONFIRMATION },
        schema: ResetAnswer,
      });
      try {
        await afterReset?.();
      } catch {
        // Swept on the next launch, sign-out or deletion.
      }
      return { status: "reset", profile: result.profile };
    } catch (error) {
      if (!(error instanceof BackendError)) {
        return { status: "failed" };
      }
      if (error.status === 403 && error.code === RECENT_LOGIN_REQUIRED_CODE) {
        return { status: "recentLoginRequired" };
      }
      if (error.status === 409 && error.code === BUSINESS_HAS_PEOPLE_CODE) {
        return { status: "businessHasPeople" };
      }
      if (error.kind === "unavailable") {
        return { status: "noAnswer" };
      }
      return { status: "failed" };
    }
  };
}

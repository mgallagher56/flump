/**
 * Changing the email the person signs in with, as web's `emailChange.server.ts`: one post has a
 * code sent to the new address, the other uses it. The client passed in is built with
 * `DELETE_TIMEOUT_MS` (`authDeps.ts`), as the sign-in provider answers each step.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import { ConfirmEmailChangeResponse, StartEmailChangeResponse } from "@flump/api-contract";
import { emailChangeProblem } from "@flump/copy/emailChange";
import type { EmailChangeProblem } from "@flump/copy/emailChange";

export type StartEmailChangeOutcome = { ok: true } | { ok: false; problem: EmailChangeProblem };
export type ConfirmEmailChangeOutcome =
  | { ok: true; email: string }
  | { ok: false; problem: EmailChangeProblem };

const refused = (error: unknown): { ok: false; problem: EmailChangeProblem } => ({
  ok: false,
  problem: emailChangeProblem(error instanceof BackendError ? error.code : undefined),
});

export function createStartEmailChange(
  client: ApiClient,
): (newEmail: string) => Promise<StartEmailChangeOutcome> {
  return async (newEmail) => {
    try {
      await client.request("/user-profile/email-change", {
        method: "POST",
        body: { newEmail },
        // Read loosely: a field a newer backend adds never makes a code that was sent look failed.
        schema: StartEmailChangeResponse.loose(),
      });
      return { ok: true };
    } catch (error) {
      return refused(error);
    }
  };
}

export function createConfirmEmailChange(
  client: ApiClient,
): (code: string) => Promise<ConfirmEmailChangeOutcome> {
  return async (code) => {
    try {
      const { email } = await client.request("/user-profile/email-change/confirm", {
        method: "POST",
        body: { code },
        schema: ConfirmEmailChangeResponse.loose(),
      });
      return { ok: true, email };
    } catch (error) {
      return refused(error);
    }
  };
}

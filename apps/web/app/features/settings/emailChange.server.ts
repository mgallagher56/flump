import { ConfirmEmailChangeResponse, StartEmailChangeResponse } from "@flump/api-contract";
import { emailChangeProblem } from "@flump/copy/emailChange";
import type { EmailChangeStep } from "@flump/copy/emailChange";
import type { ActionFunctionArgs } from "react-router";
import { data } from "react-router";
import { readAccountEmail } from "~/services/account-email.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isAccountErased, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession, refreshAuthSession, requireAccessToken } from "~/utils/auth.server";
import { CONFIRM_EMAIL_CHANGE_INTENT, START_EMAIL_CHANGE_INTENT } from "./emailChange";
import type { EmailChangeActionData } from "./emailChange";

/** The sign-in provider answers each step, and may be read twice: longer than an ordinary write. */
const TIMEOUT_MS = 35_000;

const answer = (value: EmailChangeActionData, status = 200) =>
  data(value, { status, headers: { "Cache-Control": "no-store" } });

const text = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const STEPS: Record<string, EmailChangeStep> = {
  [START_EMAIL_CHANGE_INTENT]: "start",
  [CONFIRM_EMAIL_CHANGE_INTENT]: "confirm",
};

/**
 * Changes the email the person signs in with, in two posts: one has a code sent to the new address
 * and one uses it. A confirmed change refreshes the web session, whose own copy of the address
 * would otherwise show the old one on every page until its token next ran out.
 */
export async function emailChangeAction(args: ActionFunctionArgs) {
  const form = await args.request.formData();
  const step = STEPS[text(form, "intent")];
  if (!step) {
    return answer({ step: "start", ok: false, problem: "failed" }, 400);
  }
  const session = await getAuthSession(args, { ensureSignedIn: true });
  const accessToken = requireAccessToken(session);
  try {
    if (step === "start") {
      await backendFetch("/user-profile/email-change", {
        accessToken,
        method: "POST",
        body: { newEmail: text(form, "newEmail") },
        schema: StartEmailChangeResponse,
        timeoutMs: TIMEOUT_MS,
      });
    } else {
      await backendFetch("/user-profile/email-change/confirm", {
        accessToken,
        method: "POST",
        body: { code: text(form, "code") },
        schema: ConfirmEmailChangeResponse,
        timeoutMs: TIMEOUT_MS,
      });
    }
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error) || isAccountErased(error)) {
      throwRouteError(error);
    }
    const problem = emailChangeProblem(error.code);
    if (step === "confirm" && problem === "failed") {
      // The change may have been made, and the person is told to look at the address on the page. So
      // the session is renewed as after a change, and a 200 has the page's loader run again: only
      // once Flump answers, or that load would fail and replace the page and this message.
      await refreshAuthSession(args, session);
      if (await readAccountEmail(accessToken, args.request.signal)) {
        return answer({ step, ok: false, problem });
      }
    }
    return answer({ step, ok: false, problem }, error.status ?? 502);
  }
  if (step === "confirm") {
    await refreshAuthSession(args, session);
  }
  return answer({ step, ok: true });
}

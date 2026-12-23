import type { EmailChangeProblem, EmailChangeStep } from "@flump/copy/emailChange";
import { data } from "react-router";
import type { ClientActionFunctionArgs } from "react-router";

/** Form intents the Profile route's action dispatches on. */
export const START_EMAIL_CHANGE_INTENT = "start-email-change";
export const CONFIRM_EMAIL_CHANGE_INTENT = "confirm-email-change";

/** What the action answers each step with. */
export type EmailChangeActionData =
  | { step: EmailChangeStep; ok: true }
  | { step: EmailChangeStep; ok: false; problem: EmailChangeProblem };

/**
 * Posts to the server's action, and answers in the dialog when the website cannot be reached. A
 * failed request would otherwise replace the page, and what was typed, with the error page.
 */
export async function emailChangeClientAction({
  request,
  serverAction,
}: Pick<ClientActionFunctionArgs, "request" | "serverAction">) {
  const form = await request.clone().formData();
  try {
    return await serverAction<EmailChangeActionData>();
  } catch (error) {
    // What `fetch` throws with no connection. A redirect or an error page goes on as it is.
    if (!(error instanceof TypeError)) {
      throw error;
    }
    const step = form.get("intent") === CONFIRM_EMAIL_CHANGE_INTENT ? "confirm" : "start";
    const answer: EmailChangeActionData = { step, ok: false, problem: "failed" };
    // The status stops React Router loading the page again, which would fail too and replace it.
    return data(answer, { status: 503 });
  }
}

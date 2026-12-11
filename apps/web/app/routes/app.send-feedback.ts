import { CreateFeedbackRequest, CreateFeedbackResponse, IdempotencyKey } from "@flump/api-contract";
import type { ActionFunctionArgs } from "react-router";
import { data } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";
import { APP_VERSION } from "~/utils/support";

export type SendFeedbackActionData =
  | { success: true; id: string }
  | { success: false; error: string };

/** Shown when what was sent does not fit the contract (an empty or very long message). */
export const SEND_FEEDBACK_INVALID =
  "Write a message of up to 4,000 characters and choose what it is about.";

/**
 * Resource route (no default export) for "Send feedback" from the avatar menu and the footer: one
 * `POST /feedback` made on the server with the session's token, so the browser's `/api` proxy
 * allow-list stays as it is. The dialog sends the kind, the message, the page's source key and one
 * key per draft, forwarded as the Idempotency-Key so a retry replays the first answer. The app
 * version and the platform are added here. Nothing else is read or sent.
 */
export const action = async (args: ActionFunctionArgs) => {
  if (args.request.method.toUpperCase() !== "POST") {
    return data<SendFeedbackActionData>(
      { success: false, error: "That did not work. Try again." },
      { status: 405 },
    );
  }
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/feedback"));
  }
  const form = await args.request.formData();
  const parsed = CreateFeedbackRequest.safeParse({
    kind: form.get("kind"),
    message: form.get("message"),
    source: form.get("source"),
    appVersion: APP_VERSION,
    platform: "web",
  });
  if (!parsed.success) {
    return data<SendFeedbackActionData>(
      { success: false, error: SEND_FEEDBACK_INVALID },
      { status: 400 },
    );
  }
  const key = IdempotencyKey.safeParse(form.get("key"));
  try {
    const created = await backendFetch("/feedback", {
      accessToken,
      method: "POST",
      body: parsed.data,
      idempotencyKey: key.success ? `feedback:${key.data}`.slice(0, 255) : undefined,
      schema: CreateFeedbackResponse,
      signal: args.request.signal,
    });
    return data<SendFeedbackActionData>(
      { success: true, id: created.id },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return actionErrorResponse(error);
  }
};

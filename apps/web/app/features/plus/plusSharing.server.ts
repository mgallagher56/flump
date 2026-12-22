import {
  CreatePlusInvitationResponse,
  PlusSharingDoneResponse,
  PlusSharingResponse,
} from "@flump/api-contract";
import { PLUS_FOR_TWO, PLUS_FOR_TWO_LEAVE, PLUS_FOR_TWO_REMOVE } from "@flump/copy/plusForTwo";
import { data } from "react-router";
import { expectedOrigin } from "~/security/csrf.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { PLUS_SHARING_INTENT } from "./plusSharing";
import type { PlusSharingActionData, PlusSharingIntent } from "./plusSharing";

/** GET /plus-sharing: whether the caller pays for two, who has the second place, any open link. */
export const readPlusSharing = (
  accessToken: string,
  signal?: AbortSignal,
): Promise<PlusSharingResponse> =>
  backendFetch("/plus-sharing", { accessToken, signal, schema: PlusSharingResponse });

/** What is said when a write fails. */
const FAILED: Readonly<Record<PlusSharingIntent, string>> = {
  [PLUS_SHARING_INTENT.createLink]: PLUS_FOR_TWO.linkFailed,
  [PLUS_SHARING_INTENT.cancelLink]: PLUS_FOR_TWO.cancelFailed,
  [PLUS_SHARING_INTENT.remove]: PLUS_FOR_TWO_REMOVE.failed,
  [PLUS_SHARING_INTENT.leave]: PLUS_FOR_TWO_LEAVE.failed,
};

/** Settings' action for a plan for two: make or cancel a link, remove the other person, or leave. */
export async function plusSharingAction(
  request: Request,
  accessToken: string,
  intent: PlusSharingIntent,
) {
  const noStore = { "Cache-Control": "no-store" };
  try {
    if (intent === PLUS_SHARING_INTENT.createLink) {
      const created = await backendFetch("/plus-sharing/invitations", {
        accessToken,
        method: "POST",
        body: {},
        idempotencyKey: false,
        schema: CreatePlusInvitationResponse,
      });
      // Built from the address the person is using, so the link opens the same app.
      const link = `${expectedOrigin(request)}/plus/join/${created.token}`;
      return data<PlusSharingActionData>(
        { intent, ok: true, link, expiresAt: created.expiresAt },
        { headers: noStore },
      );
    }
    if (intent === PLUS_SHARING_INTENT.cancelLink) {
      await backendFetch("/plus-sharing/invitations", {
        accessToken,
        method: "DELETE",
        schema: PlusSharingDoneResponse,
      });
    } else if (intent === PLUS_SHARING_INTENT.remove) {
      await backendFetch("/plus-sharing/remove", {
        accessToken,
        method: "POST",
        body: {},
        idempotencyKey: false,
        schema: PlusSharingDoneResponse,
      });
    } else {
      await backendFetch("/plus-sharing/leave", {
        accessToken,
        method: "POST",
        body: {},
        idempotencyKey: false,
        schema: PlusSharingDoneResponse,
      });
    }
    return data<PlusSharingActionData>({ intent, ok: true });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      throwRouteError(error);
    }
    return data<PlusSharingActionData>(
      { intent, ok: false, error: FAILED[intent] },
      { status: error.status ?? 502 },
    );
  }
}

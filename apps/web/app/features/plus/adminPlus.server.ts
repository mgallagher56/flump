import { EntitlementsResponse } from "@flump/api-contract";
import { data } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { ADMIN_PLUS_INTENT } from "./adminPlus";
import type { AdminPlusActionData } from "./adminPlus";

/**
 * Settings action handler for `intent=admin-plus`: toggles the caller's own manual Plus grant
 * via `POST /beta/admin/plus` using their access token.
 */
export async function adminPlusAction(accessToken: string, form: FormData) {
  const raw = form.get("enabled");
  if (raw !== "true" && raw !== "false") {
    return data<AdminPlusActionData>({ intent: ADMIN_PLUS_INTENT, ok: false }, { status: 400 });
  }
  try {
    const entitlements = await backendFetch("/beta/admin/plus", {
      accessToken,
      method: "POST",
      body: { enabled: raw === "true" },
      idempotencyKey: false,
      schema: EntitlementsResponse,
    });
    return data<AdminPlusActionData>({ intent: ADMIN_PLUS_INTENT, ok: true, entitlements });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      throwRouteError(error);
    }
    return data<AdminPlusActionData>(
      { intent: ADMIN_PLUS_INTENT, ok: false },
      { status: error.status ?? 502 },
    );
  }
}

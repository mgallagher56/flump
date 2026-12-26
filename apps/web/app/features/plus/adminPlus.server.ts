import { AdminPlusResponse } from "@flump/api-contract";
import { data } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isRecentLoginRequired, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { ADMIN_PLUS_INTENT } from "./adminPlus";
import type { AdminPlusActionData } from "./adminPlus";

/**
 * GET /beta/admin/plus: whether the caller's own manual admin Plus grant exists (the switch
 * state). Any failure gives null, so the switch is hidden rather than shown in a wrong state.
 */
export function readAdminPlusEnabled(
  accessToken: string,
  signal?: AbortSignal,
): Promise<boolean | null> {
  return backendFetch("/beta/admin/plus", { accessToken, signal, schema: AdminPlusResponse }).then(
    (res): boolean => res.enabled,
    (): null => null,
  );
}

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
    const adminPlus = await backendFetch("/beta/admin/plus", {
      accessToken,
      method: "POST",
      body: { enabled: raw === "true" },
      idempotencyKey: false,
      schema: AdminPlusResponse,
    });
    return data<AdminPlusActionData>({ intent: ADMIN_PLUS_INTENT, ok: true, adminPlus });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      throwRouteError(error);
    }
    if (isRecentLoginRequired(error)) {
      return data<AdminPlusActionData>(
        { intent: ADMIN_PLUS_INTENT, ok: false, signInAgain: true },
        { status: 403 },
      );
    }
    return data<AdminPlusActionData>(
      { intent: ADMIN_PLUS_INTENT, ok: false },
      { status: error.status ?? 502 },
    );
  }
}

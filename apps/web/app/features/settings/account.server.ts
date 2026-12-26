import { DeleteUserResponse as DeleteUserResponseSchema } from "@flump/api-contract";
import { PRODUCT } from "@flump/product";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirectDocument } from "react-router";
import { clearDevice } from "~/features/sign-in/signInCookies.server";
import { appendSessionClearCookies } from "~/security/session-cookies.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { streamDownload } from "~/services/download.server";
import type { DownloadDeps } from "~/services/download.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { ACCOUNT_DELETED_PATH, DELETE_ACCOUNT_CONFIRMATION } from "./account";
import type { DeleteAccountActionData, DeleteUserResponse } from "./account";

/** Deleting every row can take longer than an ordinary write. */
export const DELETE_TIMEOUT_MS = 30_000;
/** The two files a person can download: where the backend serves each, and what it is. */
const EXPORT_FILES = {
  json: {
    path: "/user-profile/export",
    contentType: "application/json; charset=utf-8",
    filename: new RegExp(`^${PRODUCT.fileSlug}-export-\\d{4}-\\d{2}-\\d{2}\\.json$`),
  },
  csv: {
    path: "/user-profile/export/csv",
    contentType: "text/csv; charset=utf-8",
    filename: new RegExp(`^${PRODUCT.fileSlug}-export-\\d{4}-\\d{2}-\\d{2}\\.csv$`),
  },
} as const;

const outcome = (value: DeleteAccountActionData["outcome"], status: number) =>
  data<DeleteAccountActionData>(
    { outcome: value },
    { status, headers: { "Cache-Control": "no-store" } },
  );

/**
 * Deletes the signed-in person's account (`profile.deleteUser`). On `deleted` it ends the web
 * session and sends the browser, with a full document load so no in-memory state survives, to the
 * signed-out confirmation page. `identity_pending`, a rate limit and any other failure come back
 * as data so the dialog can say what happened; repeating the request is safe.
 */
export async function deleteAccountAction(args: ActionFunctionArgs, formData: FormData) {
  if (formData.get("confirmation") !== DELETE_ACCOUNT_CONFIRMATION) {
    return outcome("failed", 400);
  }

  const token = requireAccessToken(await getAuthSession(args, { ensureSignedIn: true }));
  let result: DeleteUserResponse | undefined;
  try {
    result = await backendFetch("/user-profile", {
      accessToken: token,
      method: "DELETE",
      schema: DeleteUserResponseSchema,
      body: { confirmation: DELETE_ACCOUNT_CONFIRMATION },
      signal: args.request.signal,
      timeoutMs: DELETE_TIMEOUT_MS,
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 429) {
      return outcome("rate_limited", 429);
    }
    if (error instanceof BackendError && error.code === "business_has_people") {
      return outcome("business_has_people", 409);
    }
    // The only 403 this owner-scoped route sends is the recent-login check
    // (`error: "recent_login_required"`); backendFetch does not pass the body on.
    if (error instanceof BackendError && error.kind === "forbidden") {
      return outcome("recent_login_required", 403);
    }
    if (error instanceof BackendError) {
      console.error("Account deletion failed", { kind: error.kind, status: error.status });
      return outcome("failed", 502);
    }
    throw error;
  }

  if (result?.status === "identity_pending") {
    return outcome("identity_pending", 200);
  }
  if (result?.status !== "deleted") {
    return outcome("failed", 502);
  }

  // The same cookie set `/logout` clears (`sessionClearCookies`). The WorkOS session is not ended
  // separately: the backend has removed the login it belongs to.
  const headers = appendSessionClearCookies(
    new Headers({ "Cache-Control": "no-store" }),
    args.request,
  );
  headers.append("Set-Cookie", await clearDevice(args.request));
  return redirectDocument(ACCOUNT_DELETED_PATH, { headers });
}

/**
 * Streams the signed-in person's export file (`profile.export`) through the web session.
 * `?format=csv` asks for the spreadsheet; anything else is the JSON document.
 */
export function exportAccountData(
  args: LoaderFunctionArgs,
  { now = () => new Date(), ...deps }: DownloadDeps & { now?: () => Date } = {},
): Promise<Response> {
  const format = new URL(args.request.url).searchParams.get("format") === "csv" ? "csv" : "json";
  const fallback = `${PRODUCT.fileSlug}-export-${now().toISOString().slice(0, 10)}.${format}`;
  return streamDownload(args, { ...EXPORT_FILES[format], fallback }, deps);
}

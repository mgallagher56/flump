import { AccountExportSummaryResponse } from "@flump/api-contract";
import { backendFetch } from "~/services/backend-client.server";

/**
 * Whether to offer "Download your data" on the terms screen: only when the backend says the account
 * holds something to export (`GET /user-profile/export/summary`). A brand-new account has nothing. If the
 * answer cannot be had, the download is offered: a missing data-rights control is worse than one
 * that downloads an almost empty file.
 */
export async function offerDataDownload(accessToken: string, signal?: AbortSignal) {
  try {
    const { hasData } = await backendFetch("/user-profile/export/summary", {
      accessToken,
      schema: AccountExportSummaryResponse,
      signal,
    });
    return hasData;
  } catch {
    return true;
  }
}

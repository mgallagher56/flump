import { PayHistoryListResponse } from "@flump/api-contract";
import type { PayHistoryEntryDto } from "@flump/api-contract";
import { backendFetch } from "~/services/backend-client.server";

/** The pay history, oldest first. Null when it could not be read: the rest of the page still shows. */
export async function loadPayHistory(
  accessToken: string | null | undefined,
  signal: AbortSignal,
): Promise<Array<PayHistoryEntryDto> | null> {
  if (!accessToken) {
    return null;
  }
  const list = await backendFetch("/user-profile/pay-history", {
    accessToken,
    signal,
    schema: PayHistoryListResponse,
  }).catch((): null => null);
  return list?.entries ?? null;
}

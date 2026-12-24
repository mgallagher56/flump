import {
  AccountListResponse,
  TaxRecordListResponse,
  UserProfileResponse,
} from "@flump/api-contract";
import type { MtdIncomeTaxPosition, TaxRecordFields } from "@flump/finance-engine";
import { backendFetch, backendFetchAll } from "~/services/backend-client.server";
import { mtdNoticePosition } from "./mtdNotice";

export interface MtdNotice {
  position: MtdIncomeTaxPosition;
  /** The tax records read for it, or null when they could not be read. */
  records: Array<TaxRecordFields> | null;
}

/**
 * The Making Tax Digital position for a page that does not load tax records itself (Invoicing),
 * with the records it read. Reads the profile too, and accounts only when a rental record needs its
 * share. The line is optional, so any failure gives no line rather than failing the page.
 */
export async function loadMtdNotice(
  accessToken: string,
  signal: AbortSignal,
  today: string,
): Promise<MtdNotice> {
  // Settled apart, so a failed profile or account read still leaves the records.
  const [recordsRead, profileRead] = await Promise.allSettled([
    backendFetchAll("/tax-records", { accessToken, signal, schema: TaxRecordListResponse }),
    backendFetch("/user-profile", { accessToken, signal, schema: UserProfileResponse }),
  ]);
  if (recordsRead.status === "rejected") {
    return { position: { kind: "none" }, records: null };
  }
  // The contract leaves the optional dates out; the engine reads a missing one as null.
  const records = recordsRead.value.map((r) => ({
    ...r,
    endDate: r.endDate ?? null,
    notes: r.notes ?? null,
  }));
  if (profileRead.status === "rejected") {
    return { position: { kind: "none" }, records };
  }
  try {
    const accounts = records.some((r) => r.source === "rental")
      ? await backendFetchAll("/accounts", { accessToken, signal, schema: AccountListResponse })
      : [];
    const position = mtdNoticePosition({
      records,
      employmentType: profileRead.value?.employmentType ?? null,
      accounts,
      today,
    });
    return { position, records };
  } catch {
    return { position: { kind: "none" }, records };
  }
}

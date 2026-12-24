/**
 * Shared Making Tax Digital notice position hooks (E12 S23, lifted from `useSelfAssessmentData.ts`).
 *
 * Self Assessment already reads `/tax-records`, `/accounts` and `/user-profile`, so it calls
 * `useMtdNoticePositionFromRows` directly. Screens that do not load tax records (Work log and
 * invoicing) call `useMtdNotice`, which reads them softly and returns `{ kind: "none" }`
 * on any failure so the notice never fails the host screen (matching web's `mtdNotice.server.ts`).
 */
import {
  mtdIncomeTaxPosition,
  rentalSharesFromAccounts,
} from "@flump/finance-engine/self-assessment";
import type { MtdIncomeTaxPosition } from "@flump/finance-engine/self-assessment";
import { useMemo } from "react";
import { useAccountsWithClosed } from "../../data/checkIn";
import { profileEmploymentType, useProfile } from "../../data/profile";
import { useTaxRecordsQuery } from "../../data/taxRecords";
import type { AppTaxRecord } from "../../data/taxRecords";

type RentalAccounts = Parameters<typeof rentalSharesFromAccounts>[0];
type MtdInput = Parameters<typeof mtdIncomeTaxPosition>[0];
type MtdRecords = MtdInput["records"];
type MtdEmploymentType = MtdInput["employmentType"];

function toMtdEmploymentType(value: string | null | undefined): MtdEmploymentType {
  return value === "employed" || value === "self-employed" || value === "other" ? value : null;
}

export interface MtdNoticePositionRowsInput {
  records: MtdRecords | undefined;
  accounts: RentalAccounts | undefined;
  employmentType: string | null | undefined;
  today: string;
}

/**
 * Computes the Making Tax Digital notice position from already-loaded rows, or `{ kind: "none" }`
 * when the rows are absent.
 */
export function useMtdNoticePositionFromRows({
  records,
  accounts,
  employmentType,
  today,
}: MtdNoticePositionRowsInput): MtdIncomeTaxPosition {
  const normalizedEmployment = toMtdEmploymentType(employmentType);
  return useMemo((): MtdIncomeTaxPosition => {
    if (!records || !accounts) {
      return { kind: "none" };
    }
    return mtdIncomeTaxPosition({
      records,
      employmentType: normalizedEmployment,
      asOf: today,
      rentalShares: rentalSharesFromAccounts(accounts),
    });
  }, [records, accounts, normalizedEmployment, today]);
}

export interface MtdNotice {
  position: MtdIncomeTaxPosition;
  /** The tax records read for it: undefined while loading, null when they could not be read. */
  records: ReadonlyArray<AppTaxRecord> | null | undefined;
}

/**
 * Soft-failing Making Tax Digital notice hook for screens that do not load tax records themselves.
 * Reads `/tax-records`, `/user-profile`, and `/accounts` only when rental records exist; any error
 * returns `{ kind: "none" }` rather than failing the page. The records it read come back too.
 */
export function useMtdNotice({
  online = true,
  today,
}: {
  online?: boolean;
  today: string;
}): MtdNotice {
  const records = useTaxRecordsQuery({ enabled: online });
  const profile = useProfile({ enabled: online });
  const hasRental = records.data?.some((r) => r.source === "rental") ?? false;
  const accounts = useAccountsWithClosed({ enabled: online && hasRental });

  const readyRecords =
    !online ||
    records.error ||
    records.data === undefined ||
    profile.error ||
    profile.data === undefined
      ? undefined
      : records.data;
  const readyAccounts =
    readyRecords === undefined
      ? undefined
      : hasRental
        ? accounts.error || accounts.data === undefined
          ? undefined
          : accounts.data
        : [];

  const position = useMtdNoticePositionFromRows({
    records: readyRecords,
    accounts: readyAccounts,
    employmentType: readyRecords !== undefined ? profileEmploymentType(profile.data) : null,
    today,
  });
  return { position, records: records.error || !online ? null : records.data };
}

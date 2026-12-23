/**
 * "Your tax allowances" on the Savings screen, as one state. The accounts and the profile are the
 * check-in's; the tax records are `GET /tax-records`, asked for only while the panel shows. Every
 * figure comes from the engine's `selectTaxAllowances`, which web's Savings loader calls too.
 *
 * - "off": outside the UK, the `allowances` rollout area not known to be open, or a profile this
 *   version cannot read. Unlike other areas, not knowing means off: the panel is new.
 * - The records are never kept for offline reading, so offline, or after a failed read, the two
 *   allowances worked out from them say so and the ISA row still has its figure.
 */
import { selectTaxAllowances } from "@flump/finance-engine/savings";
import type { TaxAllowances } from "@flump/finance-engine/savings";
import { useMemo, useState } from "react";
import { useUkRules } from "../../country/ukRules";
import { useCheckInQueries } from "../../data/checkIn";
import { useFeatures } from "../../data/features";
import { parsePayProfile } from "../../data/pay";
import { useTaxRecordsQuery } from "../../data/taxRecords";

export type TaxAllowancesState =
  | { status: "off" }
  | { status: "loading" }
  | { status: "ready"; allowances: TaxAllowances };

export function useTaxAllowances({
  offline,
  now,
}: {
  offline: boolean;
  now: () => Date;
}): TaxAllowancesState {
  const ukRules = useUkRules();
  const features = useFeatures({ enabled: !offline });
  const open = ukRules && features?.includes("allowances") === true;
  const { accounts, closedAccounts, profile } = useCheckInQueries();
  const records = useTaxRecordsQuery({ enabled: open && !offline });
  const [today] = useState(now);
  const facts = useMemo(
    () => (open && profile.data ? parsePayProfile(profile.data) : null),
    [open, profile.data],
  );
  // Once a read has failed the panel stays up while it is tried again.
  const rows = records.data ?? (offline || records.isFetched ? null : undefined);
  const allowances = useMemo(
    () =>
      facts && accounts.data && rows !== undefined
        ? selectTaxAllowances({
            accounts: accounts.data,
            closedAccounts,
            facts,
            records: rows,
            today,
          })
        : null,
    [facts, accounts.data, closedAccounts, rows, today],
  );
  if (!facts) {
    return { status: "off" };
  }
  return allowances ? { status: "ready", allowances } : { status: "loading" };
}

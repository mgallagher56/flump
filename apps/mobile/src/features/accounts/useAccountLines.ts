import { selectAccountLines } from "@flump/finance-engine/accounts";
import type { AccountLines } from "@flump/finance-engine/accounts";
import { useMemo } from "react";
import { useCheckInQueries } from "../../data/checkIn";
import { londonToday } from "../check-in/useCheckInData";

const NO_DEBTS: ReadonlyArray<never> = [];

interface LinesInput {
  /** The debts behind the page's debt-free date, or none when it has no date. */
  debts?: Parameters<typeof selectAccountLines>[1]["debts"];
  /** What the pay-based pension takes in each month. */
  workplacePensionMonthly?: number;
  today: Date;
}

/** One page's balance over time, from the check-in's saved rows and the same engine call as web's. */
export function useAccountLines(
  key: "savings" | "debt" | "pension",
  { debts = NO_DEBTS, workplacePensionMonthly = 0, today }: LinesInput,
): AccountLines | null {
  const { accounts, closedAccounts, details } = useCheckInQueries();
  const a = accounts.data;
  const d = details.data;
  return useMemo(
    () =>
      a && d
        ? selectAccountLines(key, {
            accounts: [...a, ...closedAccounts],
            details: d,
            currentMonth: londonToday(today).month,
            debts,
            asOf: today,
            workplacePensionMonthly,
          })
        : null,
    [key, a, closedAccounts, d, debts, today, workplacePensionMonthly],
  );
}

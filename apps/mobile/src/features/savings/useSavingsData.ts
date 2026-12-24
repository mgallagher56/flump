/**
 * What the Savings screen shows (E12 S12, plan 9.10e), as one state: loading, not set up, an error
 * with the reason and a way to try again (a failed read is never "No savings accounts yet"), or
 * ready with the page. It reads the check-in's queries (accounts, details, profile), each once, and
 * every figure and rule comes from the engine's `selectSavingsPageFromRows`, whose parts web's
 * Savings page calls too: the app adds, subtracts and compares no money.
 */
import type { AccountLines } from "@flump/finance-engine/accounts";
import { selectSavingsPageFromRows } from "@flump/finance-engine/savings";
import type { SavingsPage } from "@flump/finance-engine/savings";
import { useMemo, useState } from "react";
import { useUkRules } from "../../country/ukRules";
import { useCheckInQueries } from "../../data/checkIn";
import type { ApiProblem } from "../../data/problems";
import { useAccountLines } from "../accounts/useAccountLines";
import { londonToday, useCheckInData } from "../check-in/useCheckInData";

export type SavingsPageState = SavingsPage;

export type SavingsDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | {
      status: "ready";
      page: SavingsPageState;
      /** The Europe/London month the page was read in, "YYYY-MM" ("Reached by" counts from it). */
      currentMonth: string;
      /** The balance over time, or null with too little saved to draw. */
      lines: AccountLines | null;
    };

export function useSavingsData(now: () => Date = () => new Date()): SavingsDataState {
  const checkIn = useCheckInData(now);
  const { accounts, closedAccounts, details } = useCheckInQueries();
  // The date the ISA months, the tax year and the London month are read from, once per screen.
  const [today] = useState(now);
  const [currentMonth] = useState(() => londonToday(today).month);
  // Outside the UK there is no ISA card and no tax-free line.
  const ukRules = useUkRules();
  const a = accounts.data;
  const d = details.data;
  const ready = checkIn.status === "ready";
  const page = useMemo(
    () =>
      ready
        ? selectSavingsPageFromRows({
            accounts: a,
            closedAccounts,
            details: d,
            today,
            currentMonth,
            ukRules,
          })
        : null,
    [ready, a, closedAccounts, d, today, currentMonth, ukRules],
  );
  const lines = useAccountLines("savings", { today });
  if (checkIn.status !== "ready") {
    return checkIn;
  }
  if (!page) {
    return { status: "loading" };
  }
  return { status: "ready", page, currentMonth, lines };
}

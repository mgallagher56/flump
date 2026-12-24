/**
 * What the Pension screen shows (E12 S12, plan 9.10e), as one state: loading, not set up, an error
 * with the reason and a way to try again (a failed read is never "No pension pots yet"), or ready
 * with the page. It reads the check-in's queries (accounts, details, profile), each once. Every
 * figure, rule and sentence comes from the engine (`selectPensionPageFromRows`), which web's
 * Pension page calls too: the app adds, subtracts and compares no money.
 */
import type { AccountLines } from "@flump/finance-engine/accounts";
import { selectPensionPageFromRows, workplacePensionMonthly } from "@flump/finance-engine/pension";
import type { PensionPage } from "@flump/finance-engine/pension";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useUkRules } from "../../country/ukRules";
import { useCheckInQueries } from "../../data/checkIn";
import type { ApiProblem } from "../../data/problems";
import { parsePensionProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { useAccountLines } from "../accounts/useAccountLines";
import { useCheckInData } from "../check-in/useCheckInData";

export type PensionDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | {
      status: "ready";
      page: PensionPage;
      today: Date;
      /** The balance over time, or null with too little saved to draw. */
      lines: AccountLines | null;
    };

export function usePensionData(now: () => Date = () => new Date()): PensionDataState {
  const checkIn = useCheckInData(now);
  const { accounts, details, profile } = useCheckInQueries();
  // The day the tax year is read from, once per screen, as web reads it once.
  const [today] = useState(now);
  const queryClient = useQueryClient();
  const a = accounts.data;
  const d = details.data;
  const p = profile.data;
  const ready = checkIn.status === "ready";
  const facts = useMemo(() => (ready ? parsePensionProfile(p) : undefined), [ready, p]);
  const page = useMemo(() => {
    if (!facts || !a || !d) {
      return null;
    }
    return selectPensionPageFromRows({
      accounts: a,
      details: d,
      // The contract's own answer: the engine reads only the fields it knows.
      profile: facts,
      today,
    });
  }, [facts, a, d, today]);
  const ukRules = useUkRules();
  const lines = useAccountLines("pension", {
    workplacePensionMonthly: ukRules ? workplacePensionMonthly(facts, today) : 0,
    today,
  });

  if (checkIn.status === "notSetUp" || checkIn.status === "error") {
    return checkIn;
  }
  if (facts === null) {
    const retryProfile = () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    return { status: "error", problem: "outOfStep", retry: retryProfile };
  }
  if (!page) {
    return { status: "loading" };
  }
  return { status: "ready", page, today, lines };
}

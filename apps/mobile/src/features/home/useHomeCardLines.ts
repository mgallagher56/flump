import { selectHomeCardLinesFromRows } from "@flump/finance-engine/home-cards";
import type { HomeCardLines, HomeCards } from "@flump/finance-engine/home-cards";
import { useMemo } from "react";
import { londonToday } from "../check-in/useCheckInData";
import type { CheckInDataState } from "../check-in/useCheckInData";
import type { HomeDataState } from "./useHomeData";

export function useHomeCardLines(
  home: HomeDataState,
  checkIn: CheckInDataState,
  cards: HomeCards | null,
): HomeCardLines | null {
  const rows = home.status === "ready" && home.rows.status === "ready" ? home.rows.value : null;
  const inputs = checkIn.status === "ready" ? checkIn.inputs : null;
  return useMemo(
    () =>
      rows && inputs && cards
        ? selectHomeCardLinesFromRows({
            accounts: rows.accounts ?? [],
            closedAccounts: rows.closedAccounts ?? [],
            details: inputs.details,
            profile: rows.profile,
            currentMonth: londonToday(rows.today).month,
            latestCheckInMonth: inputs.latestCompletedMonth,
            debts: cards.debt.debts,
            asOf: rows.today,
          })
        : null,
    [rows, inputs, cards],
  );
}

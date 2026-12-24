/**
 * What the Mortgage screen shows (E12 S11, plan 9.10c), as one state: loading, not set up, an
 * error with the reason and a way to try again (a failed read is never "No mortgage added"), or
 * ready with the page. It reads the check-in's queries (accounts, details, profile), each once.
 * Every figure and rule comes from the engine (`selectMortgagePageFromRows`), which web's Mortgage
 * page calls too: the app adds, subtracts and compares no money.
 */
import { UserProfileResponse } from "@flump/api-contract";
import { selectMortgageLines } from "@flump/finance-engine/accounts";
import type { AccountLines } from "@flump/finance-engine/accounts";
import {
  btlAccountTerm,
  mortgageAccountFigures,
  selectMortgageHistory,
  selectMortgagePageFromRows,
} from "@flump/finance-engine/mortgage";
import type {
  MortgageChoice,
  MortgageHistory,
  MortgagePageFromRows,
  MortgagePageRows,
} from "@flump/finance-engine/mortgage";
import type { MortgageBesidePensionSaved } from "@flump/finance-engine/mortgage-beside-pension";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useCheckInQueries } from "../../data/checkIn";
import type { ApiProblem } from "../../data/problems";
import { parsePensionProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import type { FormAccount } from "../accounts/useAccountForm";
import { londonToday, useCheckInData } from "../check-in/useCheckInData";

/** The profile facts the page reads, each optional, other fields ignored. */
const MortgageProfile = UserProfileResponse.pick({
  hasMortgage: true,
  housingStatus: true,
  updatedAt: true,
})
  .partial()
  .loose();
type MortgageProfile = ReturnType<typeof MortgageProfile.parse>;

const savedNumber = (value: number | string | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

function formAccount(rows: MortgagePageRows["accounts"], id: string | null): FormAccount | null {
  const row = id === null ? undefined : rows?.find((a) => a.id === id);
  return row?.id
    ? {
        ...row,
        id: row.id,
        balance: Number(row.balance ?? 0),
        interestRate: savedNumber(row.interestRate),
        monthlyContribution: savedNumber(row.monthlyContribution),
        creditLimit: savedNumber(row.creditLimit),
        sharePercent: savedNumber(row.sharePercent),
      }
    : null;
}

export type MortgageDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | {
      status: "ready";
      page: MortgagePageFromRows;
      account: FormAccount | null;
      /** The shown kind's mortgages, each with its whole stored balance, for the picker. */
      choices: ReadonlyArray<{ id: string; name: string | null; balance: number }>;
      /** Buy to let's what-if term: the one saved on the only buy-to-let mortgage, else 0 (P40). */
      btlTerm: number;
      /**
       * "Your recorded balances" for the shown mortgage (E30 v2 V3), from the same engine call as
       * web's; null below two recorded months or with no mortgage shown.
       */
      history: MortgageHistory | null;
      /** The shown mortgage's balance over time, the whole loan. */
      lines: AccountLines | null;
      /**
       * What "Overpay beside a pension" reads. Its profile is null when the pay facts do not
       * parse: the tool then offers a pension of the person's own, which needs none of them.
       */
      besidePension: MortgageBesidePensionSaved;
    };

export function useMortgageData(
  choice: MortgageChoice | null,
  now: () => Date = () => new Date(),
): MortgageDataState {
  const checkIn = useCheckInData(now);
  const { accounts, details, profile } = useCheckInQueries();
  // The day fix-end dates are measured from, once per screen.
  const [today] = useState(now);
  const queryClient = useQueryClient();
  const a = accounts.data;
  const d = details.data;
  const p = profile.data;
  const ready = checkIn.status === "ready";
  const facts = useMemo((): MortgageProfile | null | undefined => {
    if (!ready) {
      return undefined;
    }
    const parsed = MortgageProfile.safeParse(p ?? {});
    return parsed.success ? parsed.data : null;
  }, [ready, p]);
  const page = useMemo(() => {
    if (!facts || !a || !d) {
      return null;
    }
    return selectMortgagePageFromRows({
      accounts: a,
      details: d,
      profile: {
        hasMortgage: facts.hasMortgage ?? null,
        housingStatus: facts.housingStatus ?? null,
        updatedAt: facts.updatedAt ?? null,
      },
      today,
      choice,
    });
  }, [facts, a, d, today, choice]);
  const history = useMemo(
    () =>
      page && a && d
        ? selectMortgageHistory({
            accounts: a,
            details: d,
            mortgageId: page.selectedAccountId,
            currentMonth: londonToday(today).month,
          })
        : null,
    [page, a, d, today],
  );
  const selectedId = page?.selectedAccountId ?? null;
  const lines = useMemo(
    () =>
      a && d
        ? selectMortgageLines(selectedId, {
            accounts: a,
            details: d,
            currentMonth: londonToday(today).month,
            asOf: today,
          })
        : null,
    [selectedId, a, d, today],
  );

  const besidePension = useMemo(
    () => (a && d ? { profile: parsePensionProfile(p), accounts: a, details: d } : null),
    [a, d, p],
  );

  if (checkIn.status === "notSetUp") {
    return checkIn;
  }
  if (checkIn.status === "error") {
    return checkIn;
  }
  if (facts === null) {
    const retryProfile = () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    return { status: "error", problem: "outOfStep", retry: retryProfile };
  }
  if (!page || !a || !d || !besidePension) {
    return { status: "loading" };
  }
  return {
    status: "ready",
    page,
    account: formAccount(a, page.selectedAccountId),
    choices: page.categoryAccounts.flatMap((row) =>
      row.id
        ? [
            {
              id: row.id,
              name: row.name ?? null,
              balance: mortgageAccountFigures(a, d, row.id).balance,
            },
          ]
        : [],
    ),
    btlTerm: btlAccountTerm(a),
    history,
    lines,
    besidePension,
  };
}

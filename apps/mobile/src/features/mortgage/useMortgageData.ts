/**
 * What the Mortgage screen shows (E12 S11, plan 9.10c), as one state: loading, not set up, an
 * error with the reason and a way to try again (a failed read is never "No mortgage added"), or
 * ready with the page. It reads the check-in's queries (accounts, details, profile), each once.
 * Every figure and rule comes from the engine (`selectMortgagePageFromRows`, or `selectMortgagePage`
 * for a mortgage chosen in the picker or a tab), which web's Mortgage page calls too: the app adds,
 * subtracts and compares no money.
 */
import { UserProfileResponse } from "@flump/api-contract";
import {
  btlAccountTerm,
  mortgageAccountFigures,
  selectFixedRateEnds,
  selectMortgagePage,
  selectMortgageHistory,
  selectMortgagePageFromRows,
} from "@flump/finance-engine/mortgage";
import type {
  MortgageCategory,
  MortgageHistory,
  MortgagePageFromRows,
} from "@flump/finance-engine/mortgage";
import type { MortgageBesidePensionSaved } from "@flump/finance-engine/mortgage-beside-pension";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useCheckInQueries } from "../../data/checkIn";
import type { ApiProblem } from "../../data/problems";
import { parsePensionProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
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

/**
 * The person's choice on the screen, never stored: a tab (with both kinds) and a mortgage of that
 * kind (with two or more). Null is web's opening view: the first residential mortgage, or the
 * first buy to let one when there is no residential mortgage.
 */
export interface MortgageChoice {
  category: MortgageCategory;
  accountId: string | null;
}

export type MortgageDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | {
      status: "ready";
      page: MortgagePageFromRows;
      /** The shown kind's mortgages, each with its whole stored balance, for the picker. */
      choices: ReadonlyArray<{ id: string; name: string | null; balance: number }>;
      /** Buy to let's what-if term: the one saved on the only buy-to-let mortgage, else 0 (P40). */
      btlTerm: number;
      /**
       * "Your recorded balances" for the shown mortgage (E30 v2 V3), from the same engine call as
       * web's; null below two recorded months or with no mortgage shown.
       */
      history: MortgageHistory | null;
      /**
       * What "Overpay beside a pension" reads. Its profile is null when the pay facts do not
       * parse: the tool then offers a pension of the person's own, which needs none of them.
       */
      besidePension: MortgageBesidePensionSaved;
    };

/**
 * The page for a choice, from the engine. With no choice, web's opening view. With one, as web's
 * tab switch and account choice: that mortgage's stored figures, 0 where none is saved.
 */
function mortgagePageFor(
  rows: {
    accounts: Parameters<typeof selectMortgagePageFromRows>[0]["accounts"];
    details: Parameters<typeof selectMortgagePageFromRows>[0]["details"];
    profile: MortgageProfile;
    today: Date;
  },
  choice: MortgageChoice | null,
): MortgagePageFromRows {
  const accounts = [...(rows.accounts ?? [])];
  const details = [...(rows.details ?? [])];
  const profile = {
    hasMortgage: rows.profile.hasMortgage ?? null,
    housingStatus: rows.profile.housingStatus ?? null,
    updatedAt: rows.profile.updatedAt ?? null,
  };
  if (!choice) {
    return selectMortgagePageFromRows({ accounts, details, profile, today: rows.today });
  }
  const figures = choice.accountId
    ? mortgageAccountFigures(accounts, details, choice.accountId)
    : { balance: 0, rate: 0, term: 0 };
  const chosen = {
    category: choice.category,
    selectedAccountId: choice.accountId,
    loanAmount: figures.balance,
    interestRate: figures.rate,
    remainingTerm: figures.term,
  };
  return {
    ...selectMortgagePage({
      accounts,
      details,
      profile,
      fixedRateEnds: selectFixedRateEnds(accounts, rows.today),
      ...chosen,
    }),
    ...chosen,
  };
}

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
    return mortgagePageFor({ accounts: a, details: d, profile: facts, today }, choice);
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
    besidePension,
  };
}

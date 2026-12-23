/**
 * What the Self Assessment pages show (E12 S13, plan 9.10d), as one state: loading, not set up,
 * switched off, an error with the reason and a way to try again (a failed read is never the empty
 * state, nor £0), or ready. It reads the one cached profile, every page of `/tax-records` and the
 * accounts (each rental property's share, decision 6), and every figure, working, date and rule
 * comes from the engine's `selectSelfAssessmentPage` or `selectSelfAssessmentSource`, which web's
 * pages call too: the app does no money arithmetic. The Making Tax Digital position is web's
 * loader's (`mtdIncomeTaxPosition` on the London date, shares from Accounts).
 *
 * Offline it reads nothing: tax records are not sealed (decision 5), so the screen shows `Offline`.
 */
import { isPageEnabled } from "@flump/api-contract";
import {
  getUkCalendarDate,
  getUkTaxYearContext,
  selectSelfAssessmentPage,
  selectSelfAssessmentSource,
} from "@flump/finance-engine/self-assessment";
import type {
  MtdIncomeTaxPosition,
  SelfAssessmentPage,
  SelfAssessmentSource,
  TaxSource,
  UkTaxYearContext,
} from "@flump/finance-engine/self-assessment";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useAccountsWithClosed } from "../../data/checkIn";
import { parsePayProfile } from "../../data/pay";
import type { PayProfile } from "../../data/pay";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";
import { useProfile } from "../../data/profile";
import type { AppProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { useTaxRecordsQuery } from "../../data/taxRecords";
import type { AppTaxRecord } from "../../data/taxRecords";
import { useNeedsSetup } from "../intro/useNeedsSetup";
import { useMtdNoticePositionFromRows } from "./useMtdNoticePosition";

export type SelfAssessmentAccounts = NonNullable<ReturnType<typeof useAccountsWithClosed>["data"]>;

/** What both pages read once their reads have answered. */
interface Base {
  records: Array<AppTaxRecord>;
  accounts: SelfAssessmentAccounts;
  facts: PayProfile;
  /** Which tax year's rates apply today, read once per screen (web reads it once per page). */
  rates: UkTaxYearContext;
  /** A Scottish taxpayer: the notice says the estimate uses Scottish rates (SA-3). */
  scottish: boolean;
}

type Common =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | { status: "off"; profile: AppProfile };

export type SelfAssessmentDataState =
  | Common
  | (Base & {
      status: "ready";
      page: SelfAssessmentPage<AppTaxRecord>;
      /** Today in London (YYYY-MM-DD), read once per screen with the tax year. */
      today: string;
      mtdPosition: MtdIncomeTaxPosition;
    });

export type SelfAssessmentSourceDataState =
  | Common
  | (Base & { status: "ready"; page: SelfAssessmentSource });

type BaseState = Common | (Base & { status: "ready" });

/** The reads both pages share, with today's London date (for the Making Tax Digital line). */
function useBase(online: boolean, now: () => Date): { state: BaseState; today: string } {
  const queryClient = useQueryClient();
  const profile = useProfile({ enabled: online });
  const p = profile.data;
  const needsSetup = useNeedsSetup(p);
  const optedIn = p ? isPageEnabled(p.enabledPages ?? null, "tax") : false;
  const records = useTaxRecordsQuery({ enabled: online && optedIn });
  const accounts = useAccountsWithClosed({ enabled: online && optedIn });
  // Read once per screen: a page open across midnight keeps its year and date.
  const [{ rates, today }] = useState(() => {
    const at = now();
    return { rates: getUkTaxYearContext(at), today: getUkCalendarDate(at) };
  });
  const facts = useMemo(() => (p ? parsePayProfile(p) : undefined), [p]);

  const withToday = (state: BaseState) => ({ state, today });
  // Failed only with nothing to show: a background refetch that fails keeps the page.
  if (profile.error && p === undefined && !profile.isFetching) {
    return withToday({
      status: "error",
      problem: classifyApiError(profile.error),
      retry: () => void profile.refetch(),
    });
  }
  if (needsSetup || p === null) {
    return withToday({ status: "notSetUp" });
  }
  if (p === undefined) {
    return withToday({ status: "loading" });
  }
  if (!optedIn) {
    return withToday({ status: "off", profile: p });
  }
  const failed = [records, accounts].find((q) => q.error && q.data === undefined && !q.isFetching);
  if (failed) {
    // One Try again reads again every read that failed. A failed page of records is this error,
    // never a smaller list (`fetchAllTaxRecords`).
    const retry = () => {
      for (const q of [records, accounts]) {
        if (q.error) {
          void q.refetch();
        }
      }
    };
    return withToday({ status: "error", problem: classifyApiError(failed.error), retry });
  }
  if (facts === null) {
    // The profile's facts hold a value this version cannot read (a newer backend's).
    const retry = () => void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    return withToday({ status: "error", problem: "outOfStep", retry });
  }
  if (!facts || records.data === undefined || accounts.data === undefined) {
    return withToday({ status: "loading" });
  }
  return withToday({
    status: "ready",
    records: records.data,
    accounts: accounts.data,
    facts,
    rates,
    scottish: facts.taxRegion === "SCOTLAND",
  });
}

/**
 * The engine's facts from the saved profile: the saved salary, never a typed one (decision 4), and
 * the saved pension method.
 */
const engineFacts = (facts: PayProfile) => ({
  employmentType: facts.employmentType ?? null,
  annualSalary: facts.annualSalary ?? null,
  taxRegion: facts.taxRegion ?? null,
  isSalarySacrifice: facts.isSalarySacrifice ?? null,
});

/** The list page for the year chosen on screen (web's `?year=` param, kept only on the screen). */
export function useSelfAssessmentData(
  chosenYear: string | null,
  { online = true, now = () => new Date() }: { online?: boolean; now?: () => Date } = {},
): SelfAssessmentDataState {
  const { state, today } = useBase(online, now);
  const ready = state.status === "ready" ? state : null;
  const records = ready?.records;
  const accounts = ready?.accounts;
  const facts = ready?.facts;
  const ratesYear = ready?.rates.ratesYear;
  const page = useMemo(
    () =>
      records && accounts && facts && ratesYear
        ? selectSelfAssessmentPage({
            records,
            accounts,
            facts: engineFacts(facts),
            chosenYear,
            currentTaxYear: ratesYear,
          })
        : null,
    [records, accounts, facts, ratesYear, chosenYear],
  );
  const mtdPosition = useMtdNoticePositionFromRows({
    records,
    accounts,
    employmentType: facts?.employmentType ?? null,
    today,
  });
  if (state.status !== "ready") {
    return state;
  }
  return page ? { ...state, page, today, mtdPosition } : { status: "loading" };
}

/** One income source's page for its `?year=` param. */
export function useSelfAssessmentSourceData(
  source: TaxSource,
  yearParam: string | null | undefined,
  { online = true, now = () => new Date() }: { online?: boolean; now?: () => Date } = {},
): SelfAssessmentSourceDataState {
  const { state } = useBase(online, now);
  const ready = state.status === "ready" ? state : null;
  const records = ready?.records;
  const accounts = ready?.accounts;
  const facts = ready?.facts;
  const ratesYear = ready?.rates.ratesYear;
  const page = useMemo(
    () =>
      records && accounts && facts && ratesYear
        ? selectSelfAssessmentSource({
            source,
            records,
            accounts,
            facts: engineFacts(facts),
            yearParam,
            currentTaxYear: ratesYear,
          })
        : null,
    [records, accounts, facts, ratesYear, source, yearParam],
  );
  if (state.status !== "ready") {
    return state;
  }
  return page ? { ...state, page } : { status: "loading" };
}

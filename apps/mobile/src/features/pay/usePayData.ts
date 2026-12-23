/**
 * What the Pay tab shows (E12 S13, plan 9.10d), as one state: loading, not set up, an error with
 * the reason and a way to try again (a failed read is never a prompt to add a salary, nor £0), or
 * ready with the page. It reads the one cached profile (`GET /user-profile`, sealed for offline
 * reading since S7), and every figure, working and rule comes from the engine's `selectPayPage`,
 * which web's Take-home pay page calls too: the app does no money arithmetic (the screen makes
 * only web's own above-zero checks on the engine's figures).
 */
import { getUkTaxYearContext, selectPayPage } from "@flump/finance-engine/pay";
import type { PayPage, UkTaxYearContext } from "@flump/finance-engine/pay";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { parsePayProfile } from "../../data/pay";
import type { PayProfile } from "../../data/pay";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";
import { useProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { useNeedsSetup } from "../intro/useNeedsSetup";

export type PayDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | {
      status: "ready";
      page: PayPage;
      /** Which tax year's rates the figures use, for the rates sentence (web's banner). */
      rates: UkTaxYearContext;
      /** The saved pay facts, as the details sheet starts from them. */
      facts: PayProfile;
    };

export function usePayData(now: () => Date = () => new Date()): PayDataState {
  const profile = useProfile();
  const queryClient = useQueryClient();
  // The rates context is read once per screen, as web reads it once per page.
  const [rates] = useState(() => getUkTaxYearContext(now()));
  const p = profile.data;
  const needsSetup = useNeedsSetup(p);
  const facts = useMemo(
    (): PayProfile | null | undefined => (p ? parsePayProfile(p) : undefined),
    [p],
  );
  const page = useMemo(
    () =>
      facts
        ? selectPayPage({
            profile: facts,
            annualSalary: facts.annualSalary,
            taxYear: rates.ratesYear,
          })
        : null,
    [facts, rates],
  );

  // Failed only with nothing to show: a background refetch that fails keeps the page.
  if (profile.error && p === undefined && !profile.isFetching) {
    return {
      status: "error",
      problem: classifyApiError(profile.error),
      retry: () => void profile.refetch(),
    };
  }
  // As web, which sends a person to onboarding until it is finished.
  if (needsSetup) {
    return { status: "notSetUp" };
  }
  if (facts === null) {
    // The profile's pay facts hold a value this version cannot read (a newer backend's).
    const retry = () => void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    return { status: "error", problem: "outOfStep", retry };
  }
  if (!facts || !page) {
    return { status: "loading" };
  }
  return { status: "ready", page, rates, facts };
}

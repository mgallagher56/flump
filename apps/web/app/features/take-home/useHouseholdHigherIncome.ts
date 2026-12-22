import { HouseholdChildBenefitChargeResponse, HouseholdResponse } from "@flump/api-contract";
import { useEffect, useState } from "react";
import { apiFetch } from "~/services/api-client";

type HigherIncome = HouseholdChildBenefitChargeResponse["higherIncome"];

/** Each of the two reads may take this long, as the pay rise page's (`loadHouseholdHigherIncome`). */
const TIMEOUT_MS = 2000;

async function askHousehold(signal: AbortSignal): Promise<HigherIncome> {
  const { household } = await apiFetch("/household", {
    schema: HouseholdResponse,
    signal,
    timeoutMs: TIMEOUT_MS,
  });
  if (!household) {
    return null;
  }
  const answer = await apiFetch("/household/child-benefit-charge", {
    schema: HouseholdChildBenefitChargeResponse,
    signal,
    timeoutMs: TIMEOUT_MS,
  });
  return answer.higherIncome;
}

/**
 * Whose saved income is higher in the person's household, for the Child Benefit charge (E34 C6):
 * asked from the browser once `ask` is true, so it never holds the page, and "checking" until the
 * answer is in. Null when the household switch is off, the person is in no household, a member has
 * not shared their income, or a read fails: the section then works as for one person.
 */
export function useHouseholdHigherIncome(ask: boolean): HigherIncome | "checking" {
  const [answer, setAnswer] = useState<HigherIncome | "checking">("checking");
  useEffect(() => {
    if (!ask) {
      return;
    }
    const controller = new AbortController();
    askHousehold(controller.signal)
      .then(setAnswer)
      .catch(() => {
        if (!controller.signal.aborted) {
          setAnswer(null);
        }
      });
    return () => controller.abort();
  }, [ask]);
  return answer;
}

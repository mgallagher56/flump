import { CHECKLIST } from "@flump/copy/home";
/**
 * The Home setup checklist's facts and writes (E12 S15), as web's `HomeDashboard`: the engine's
 * flags from the saved rows (`deriveSetupChecklistFlagsFromRows`), the tax step from this tax
 * year's active records only, the sections the person uses, and "Not for me" held on this screen
 * while it saves, undone with web's message when it does not.
 *
 * The tax records are read only while the checklist can show the tax step: not when it is closed,
 * when the person does not use the tax section, or when the step is already marked done. Offline
 * (E12 S7, they are never kept offline) or when the read fails, the tax step goes by the saved
 * completed steps alone, never by a guessed count; offline nothing is written.
 */
import { deriveSetupChecklistFlagsFromRows } from "@flump/finance-engine/onboarding";
import type { ChecklistStepKey, SetupChecklistInputs } from "@flump/finance-engine/onboarding";
import {
  getCurrentUKTaxYear,
  isRecordActiveInTaxYear,
} from "@flump/finance-engine/self-assessment";
import { useCallback, useMemo, useRef, useState } from "react";
import { useBudgetEntriesQuery } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { useFeatures } from "../../data/features";
import { useChecklistMutations } from "../../data/profile";
import { useTaxRecordsQuery } from "../../data/taxRecords";
import { pagesInOpenAreas } from "../../navigation/pageSwitches";

export interface HomeChecklist {
  inputs: SetupChecklistInputs;
  dismissed: boolean;
  skipError: string | null;
  onSkipStep: (key: ChecklistStepKey) => void;
  onDismiss: () => void;
}

/** Null until every read it needs has answered: never a checklist from rows not yet read. */
export function useSetupChecklist({ offline }: { offline: boolean }): HomeChecklist | null {
  const { accounts, profile } = useCheckInQueries();
  const features = useFeatures({ enabled: !offline });
  const budget = useBudgetEntriesQuery();
  const p = profile.data;
  const taxNeeded =
    !offline &&
    p != null &&
    p.setupChecklistDismissed !== true &&
    (p.enabledPages == null || p.enabledPages.includes("tax")) &&
    !(p.setupChecklistCompletedSteps ?? []).includes("tax");
  const tax = useTaxRecordsQuery({ enabled: taxNeeded });
  const { markStep, dismiss } = useChecklistMutations();
  const [skipped, setSkipped] = useState<ReadonlyArray<ChecklistStepKey>>([]);
  const [skipError, setSkipError] = useState<string | null>(null);
  const saving = useRef(new Set<ChecklistStepKey>());

  const onSkipStep = useCallback(
    (key: ChecklistStepKey) => {
      if (offline || saving.current.has(key)) {
        return;
      }
      saving.current.add(key);
      setSkipError(null);
      setSkipped((current) => (current.includes(key) ? current : [...current, key]));
      markStep(key, true)
        .catch(() => {
          setSkipped((current) => current.filter((k) => k !== key));
          setSkipError(CHECKLIST.skipError);
        })
        .finally(() => saving.current.delete(key));
    },
    [markStep, offline],
  );

  // Web's close hides at once and keeps no error: a failed save shows the checklist next visit.
  const onDismiss = useCallback(() => {
    if (!offline) {
      dismiss().catch(() => undefined);
    }
  }, [dismiss, offline]);

  const a = accounts.data;
  const b = budget.data;
  // Not needed, read, or failed: a failed read leaves the step to the saved completed steps.
  const records = taxNeeded ? tax.data : undefined;
  const taxRead = !taxNeeded || records !== undefined || tax.error != null;
  const inputs = useMemo((): SetupChecklistInputs | null => {
    if (!a || !b || !p || !taxRead) {
      return null;
    }
    const taxYear = getCurrentUKTaxYear();
    const completedSteps = Array.from(
      new Set([...(p.setupChecklistCompletedSteps ?? []), ...skipped]),
    );
    const flags = deriveSetupChecklistFlagsFromRows({
      accounts: a,
      budgetEntries: b,
      completedSteps,
      currentTaxYearRecordsCount: records?.filter((r) => isRecordActiveInTaxYear(r, taxYear))
        .length,
    });
    // A step whose area is not open yet (rollout flags) is left out: it would open a closed page.
    return {
      ...flags,
      setUpUnfinished: p.onboardingCompleted === false,
      completedSteps,
      enabledPages: pagesInOpenAreas(p.enabledPages, { features, country: p.country }),
    };
  }, [a, b, p, records, taxRead, skipped, features]);

  if (!inputs || !p) {
    return null;
  }
  return {
    inputs,
    dismissed: p.setupChecklistDismissed === true,
    skipError,
    onSkipStep,
    onDismiss,
  };
}

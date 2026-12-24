import {
  AccountListResponse,
  BudgetEntryListResponse,
  BudgetEntryResponse,
  hadHomeBeforeSetup,
  pickedAtSetup,
  setupPagesToSave,
  setupSectionsToSave,
  usesUkRules,
} from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { SAVE_ERRORS } from "@flump/copy/onboarding";
import { clearOnboardingSeed, splitClosedAccounts } from "@flump/finance-engine";
import {
  answersFromAccounts,
  buildOnboardingSeedJobs,
  heldSeedKeys,
  inferModules,
  leftOutAsAnswers,
  leftOutProfileUpdate,
  leftOutTakeHome,
} from "@flump/finance-engine/onboarding";
import type { LeftOutValues } from "@flump/finance-engine/onboarding";
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useOnboardingNotify } from "~/features/onboarding/notify";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import { trackAppEvent } from "~/services/analytics";
import { apiFetch, apiFetchAll } from "~/services/api-client";
import { isFeatureOn } from "~/utils/rollout";
import { forgetAiSetUpVisit } from "./aiSetUpVisit";

async function saveTakeHome(
  monthlyTakeHome: number,
  accounts: Parameters<typeof heldSeedKeys>[1],
): Promise<void> {
  const jobs = buildOnboardingSeedJobs({
    cash: 0,
    pensionPot: 0,
    mortgageBalance: 0,
    propertyValue: 0,
    unsecuredDebt: 0,
    monthlyTakeHome,
    housingStatus: null,
    monthlyHousing: 0,
    otherOutgoings: 0,
  }).filter((job) => job.enabled);
  const entries = await apiFetchAll("/budget-entries", { schema: BudgetEntryListResponse });
  const held = heldSeedKeys(jobs, accounts, entries);
  for (const job of jobs) {
    if (job.endpoint === "/budget-entries" && !held.includes(job.key)) {
      await apiFetch("/budget-entries", {
        method: "POST",
        body: job.payload,
        schema: BudgetEntryResponse,
      });
    }
  }
}

export function useAiSetUpFinish() {
  const navigate = useNavigate();
  const notify = useOnboardingNotify();
  const features = useRolloutFeatures();
  const { profile, updateProfile } = useUserProfile();
  const [opened] = useState(() => ({
    picked: pickedAtSetup(profile),
    sawHome: hadHomeBeforeSetup(profile),
  }));
  const isFinishing = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async (typed: LeftOutValues) => {
    if (isFinishing.current) {
      return;
    }
    isFinishing.current = true;
    setIsSaving(true);
    setError(null);
    const ukRules = usesUkRules(profile?.country);
    try {
      const saved = await apiFetchAll("/accounts", { schema: AccountListResponse });
      const accounts = splitClosedAccounts(saved).open;
      const enabledPages = setupPagesToSave(
        inferModules(
          { ...leftOutAsAnswers(typed, ukRules), ...answersFromAccounts(accounts) },
          { hasRentalIncome: profile?.hasRentalIncome ?? false, country: profile?.country },
        ),
        opened.picked,
      );
      await updateProfile(
        {
          ...leftOutProfileUpdate(typed, ukRules),
          enabledPages,
          dashboardWidgets: setupSectionsToSave(enabledPages, profile, opened.sawHome),
        },
        { reload: false },
      );
      const monthlyTakeHome = leftOutTakeHome(typed, profile, { ukRules });
      if (monthlyTakeHome > 0 && isFeatureOn(features, "budget")) {
        await saveTakeHome(monthlyTakeHome, accounts);
      }
      await updateProfile({ onboardingCompleted: true }, { reload: false });
    } catch {
      setError(AI_SET_UP.finish.failed);
      setIsSaving(false);
      isFinishing.current = false;
      return;
    }
    clearOnboardingSeed();
    notify(SAVE_ERRORS.saved);
    trackAppEvent({ name: "setup-done" });
    await navigate("/");
    forgetAiSetUpVisit();
  };

  return { finish: (typed: LeftOutValues) => void finish(typed), isSaving, error };
}

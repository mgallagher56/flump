import type { EnabledKey, SettingsSwitchChoices, SettingsSwitchKey } from "@flump/api-contract";
import {
  AccountListResponse,
  BudgetEntryListResponse,
  BudgetEntryResponse,
  chosenSwitches,
  CreateAccountResponse,
  SETTINGS_SWITCH_KEYS,
  usesUkRules,
} from "@flump/api-contract";
import { SAVE_ERRORS } from "@flump/copy/onboarding";
import { clearOnboardingSeed, splitClosedAccounts } from "@flump/finance-engine";
import {
  heldSeedKeys,
  isHomeAccount,
  onboardingProfileUpdate,
} from "@flump/finance-engine/onboarding";
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { hasSeenIntro } from "~/features/intro/introRoutes";
import { useUserProfile } from "~/hooks/useUserProfile";
import { trackAppEvent } from "~/services/analytics";
import { apiFetch, apiFetchAll } from "~/services/api-client";
import { buildOnboardingSeedJobs } from "~/services/onboarding-seed";
import { isDashboardWidgetKey } from "~/utils/pageConfig";
import type { DashboardWidgetKey } from "~/utils/pageConfig";
import type { OnboardingSummary } from "./deriveOnboardingSummary";
import { inferModules } from "./inferModules";
import { useOnboardingNotify } from "./notify";
import type { OnboardingValues } from "./types";

/** Nothing could be confirmed as saved. */
export const FINISH_ERROR = SAVE_ERRORS.webFinish;
/** The profile saved but some accounts or budget entries did not. */
export const PARTIAL_FINISH_ERROR = SAVE_ERRORS.partial;
const SAVED_MESSAGE = SAVE_ERRORS.saved;

/** The route action that creates a mortgage and its home in one call (routes/app.onboarding.mortgage-with-property.ts). */
export const MORTGAGE_WITH_PROPERTY_ACTION = "/app/onboarding/mortgage-with-property";

/**
 * What the account holds after the last Finish attempt: `idle` before any failed attempt,
 * `partial` once the profile is known to be saved but the rest is not, `unconfirmed` when an
 * attempt failed before anything was confirmed.
 */
export type FinishSaveState = "idle" | "partial" | "unconfirmed";

export { onboardingProfileUpdate };

/** The switches the person picked at the start of set-up, once they have been asked. */
export const pickedSwitches = (
  saved:
    | (Parameters<typeof chosenSwitches>[0] & { introsSeen?: ReadonlyArray<string> | null })
    | null,
): Array<SettingsSwitchKey> => (saved && hasSeenIntro(saved, "tour") ? chosenSwitches(saved) : []);

/**
 * The Home sections Finish saves: those of the pages it switches on, less any the person had hidden.
 * Someone using an area that needs no figures has Home before set-up is finished, so a page that is
 * on with no section there was hidden by them. `sawHome` says so (`hadHomeBeforeSetup`), as set-up
 * opened: Finish can switch that area off and be tried again.
 */
export function sectionsToSaveOnFinish(
  pages: ReadonlyArray<EnabledKey>,
  saved: {
    enabledPages?: ReadonlyArray<string> | null;
    dashboardWidgets?: ReadonlyArray<string> | null;
  } | null,
  sawHome: boolean,
): Array<DashboardWidgetKey> {
  const sections = saved?.dashboardWidgets;
  const isHidden = (key: string) =>
    Boolean(sections && sawHome && saved.enabledPages?.includes(key) && !sections.includes(key));
  // Sections are pages only: the landlord and invoicing switches have none.
  return pages.filter(isDashboardWidgetKey).filter((key) => !isHidden(key));
}

/**
 * The pages and switches Finish saves: those the answers point to (`inferModules`), with the
 * section switches already saved kept on, so Finish never turns off a switch the person chose.
 * The saved switches count as choices only once the tour is seen: the tour saves every switch
 * (Skip saves them all off). Before that the stored list is the defaults a new profile is made
 * with (`mortgage` included), or a profile that started set-up before the tour existed, so the
 * answers alone decide. `picked` is those choices as they stood when set-up opened, so a Finish that
 * saves part of the way and is tried again still knows them. `switches` is what the last step
 * switched off, which wins over both.
 */
export function pagesToSaveOnFinish(
  values: OnboardingValues,
  saved: {
    enabledPages?: ReadonlyArray<string> | null;
    hasRentalIncome?: boolean | null;
    country?: string | null;
    introsSeen?: ReadonlyArray<string> | null;
  } | null,
  switches: SettingsSwitchChoices = {},
  picked: ReadonlyArray<SettingsSwitchKey> = pickedSwitches(saved),
): Array<EnabledKey> {
  const inferred: Array<EnabledKey> = inferModules(values, {
    hasRentalIncome: saved?.hasRentalIncome ?? false,
    country: saved?.country,
  });
  const switchedOff = new Set<EnabledKey>(
    SETTINGS_SWITCH_KEYS.filter((key) => switches[key] === false),
  );
  return [...inferred, ...picked.filter((key) => !inferred.includes(key))].filter(
    (key) => !switchedOff.has(key),
  );
}

/**
 * Finish: saves the profile, then baseline accounts and budget entries (each remembered so a retry
 * never duplicates), then `onboardingCompleted`, only after everything succeeded. The server
 * profile is the only store; no client baseline is written (D31). `budgetOpen` is false while
 * Budget is not open to this person yet (rollout flags): then no budget entry is made, since no page
 * could show it. The answers passed in already leave out those for other closed areas.
 */
export function useFinishOnboarding(
  values: OnboardingValues,
  summary: OnboardingSummary,
  budgetOpen = true,
  switches: SettingsSwitchChoices = {},
  picked?: ReadonlyArray<SettingsSwitchKey>,
  sawHome = false,
) {
  const navigate = useNavigate();
  const notify = useOnboardingNotify();
  const { updateProfile, profile } = useUserProfile();
  const seededRef = useRef<Set<string>>(new Set());
  // One key per opening of onboarding, forwarded by the pair's route action as the backend
  // Idempotency-Key, so a double submit or a retry after a lost answer saves the pair once.
  const pairKeyRef = useRef<string>(
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `onboarding-${Date.now()}`,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  // A ref as well as state: the catch below must see a save made earlier in the same attempt.
  const profileSavedRef = useRef(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const submittingRef = useRef(false);

  const fail = () => {
    setAttempted(true);
    setError(profileSavedRef.current ? PARTIAL_FINISH_ERROR : FINISH_ERROR);
  };

  /** Whether the profile was saved, even if what follows it was not. */
  const finish = async (): Promise<boolean> => {
    if (!summary.canFinish || submittingRef.current) {
      return false;
    }
    let saved = false;
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    const pagesToSave = pagesToSaveOnFinish(values, profile, switches, picked);
    const dashboardWidgets = sectionsToSaveOnFinish(pagesToSave, profile, sawHome);
    // No dashboardWidgetOrder: the section order is the user's own, set on the dashboard.
    const cash = values.cashSavings ?? 0;
    const pot = values.pensionPot ?? 0;
    const mortgageBalance = values.mortgageBalance ?? 0;
    const propertyValue = values.propertyValue ?? 0;
    const unsecuredDebt = values.unsecuredDebt ?? 0;

    try {
      // Balances (cash, pension pot, cards, mortgage) are saved as account rows below, not here.
      await updateProfile({
        ...onboardingProfileUpdate(values, summary, {
          firstRun: !profile?.onboardingCompleted,
          ukRules: usesUkRules(profile?.country),
        }),
        enabledPages: pagesToSave,
        dashboardWidgets,
      });
      saved = true;
      profileSavedRef.current = true;
      setProfileSaved(true);

      // Jobs that already succeeded are remembered so a retry never creates duplicates. The
      // backend is also asked what already exists, so a retry after a reload, a crash or a lost
      // response skips records an earlier attempt created, and a figure an import already added is not
      // added again from the answers. A failed lookup stops here (no guessing).
      const [savedAccounts, existingEntries] = await Promise.all([
        apiFetchAll("/accounts", { schema: AccountListResponse }),
        apiFetchAll("/budget-entries", { schema: BudgetEntryListResponse }),
      ]);
      // A closed account is not one they have now, so it stands in for nothing they typed.
      const existingAccounts = splitClosedAccounts(savedAccounts).open;
      // Any saved property but a buy-to-let one is the home (whatever it is called), so a re-run
      // never seeds a second one and counts the home twice.
      const hasProperty = existingAccounts.some(isHomeAccount);

      const seedJobs = buildOnboardingSeedJobs({
        cash,
        pensionPot: pot,
        mortgageBalance,
        propertyValue,
        unsecuredDebt,
        monthlyTakeHome: summary.monthlyTakeHome,
        housingStatus: values.housingStatus,
        monthlyHousing: summary.monthlyHousing,
        otherOutgoings: summary.otherOutgoings,
      });
      for (const key of heldSeedKeys(seedJobs, existingAccounts, existingEntries)) {
        seededRef.current.add(key);
      }

      // Every enabled job runs even if one fails, so a retry only repeats what is missing.
      const seedResults = await Promise.allSettled(
        seedJobs.map(async (job) => {
          if (!job.enabled || (!budgetOpen && job.endpoint === "/budget-entries")) {
            return;
          }
          if (job.endpoint === "/accounts/mortgage-with-property") {
            // The mortgage and its home in one transaction. An earlier attempt may have saved
            // either one already (by its name, or any Property for the home): then only the
            // missing one is added, on its own.
            const mortgageSaved = seededRef.current.has(job.key);
            if (mortgageSaved && hasProperty) {
              return;
            }
            // Built outside the calls, so the conditional-writes law can read each call.
            const homeOnly = {
              ...job.payload.property,
              type: "Property",
              accountSubtype: "home",
              isCurrent: true,
            };
            const mortgageOnly = { ...job.payload.mortgage, type: "Mortgage" };
            if (mortgageSaved) {
              await apiFetch("/accounts", {
                method: "POST",
                body: homeOnly,
                schema: CreateAccountResponse,
              });
            } else if (hasProperty) {
              await apiFetch("/accounts", {
                method: "POST",
                body: mortgageOnly,
                schema: CreateAccountResponse,
              });
            } else {
              // Made on the server by a route action, so the browser's /api proxy allow-list is
              // unchanged (system audit slice 4).
              const response = await fetch(MORTGAGE_WITH_PROPERTY_ACTION, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ payload: job.payload, key: pairKeyRef.current }),
              });
              if (!response.ok) {
                throw new Error(`mortgage with property ${response.status}`);
              }
            }
            seededRef.current.add(job.key);
            return;
          }
          if (seededRef.current.has(job.key)) {
            return;
          }
          if (hasProperty && job.endpoint === "/accounts" && job.payload.type === "Property") {
            return;
          }
          // The method is written out in each call, so the conditional-writes law can read it.
          if (job.endpoint === "/accounts") {
            await apiFetch(job.endpoint, {
              method: "POST",
              body: job.payload,
              schema: CreateAccountResponse,
            });
          } else {
            await apiFetch(job.endpoint, {
              method: "POST",
              body: job.payload,
              schema: BudgetEntryResponse,
            });
          }
          seededRef.current.add(job.key);
        }),
      );

      if (seedResults.some((r) => r.status === "rejected")) {
        fail();
        return saved;
      }

      // Only now is onboarding complete; a failed seed leaves the flag false so the user stays here.
      // No reload here: this page's loader would redirect to the Dashboard first. The navigation
      // below loads every saved figure, the root's profile included (revalidateRootData).
      await updateProfile({ onboardingCompleted: true }, { reload: false });

      clearOnboardingSeed();
      notify(SAVED_MESSAGE);
      trackAppEvent({ name: "setup-done" });
      void navigate("/");
    } catch (error_) {
      console.error("Error saving onboarding settings:", error_);
      fail();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
    return saved;
  };

  const saveState: FinishSaveState = !attempted ? "idle" : profileSaved ? "partial" : "unconfirmed";

  return { finish, isSubmitting, error, profileSaved, saveState };
}

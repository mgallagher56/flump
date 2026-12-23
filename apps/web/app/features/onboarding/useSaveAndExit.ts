import { sectionSwitchUpdate } from "@flump/api-contract";
import type { SettingsSwitchChoices } from "@flump/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router";
import { introsSeenWith } from "~/features/intro/introRoutes";
import { useUserProfile } from "~/hooks/useUserProfile";
import {
  draftFromValues,
  SAVE_AND_EXIT_ERROR,
  SAVE_AND_EXIT_PATH,
  SAVE_AND_EXIT_PATH_ACCOUNTS_CLOSED,
} from "./draft";
import type { OnboardingValues } from "./types";

/**
 * "Save and exit": keeps the answers given so far on the profile and that set-up was left, so Home
 * opens from then on, then goes to Accounts, or Settings while Accounts is not open yet (rollout
 * flags). An area switched off on the last step is saved off too, so the menu shows what the person
 * asked for.
 */
export function useSaveAndExit(
  values: OnboardingValues,
  employmentAnswered = false,
  accountsOpen = true,
  switches: SettingsSwitchChoices = {},
) {
  const navigate = useNavigate();
  const { updateProfile, profile } = useUserProfile();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saveAndExit = async () => {
    if (isSaving) {
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const off = Object.fromEntries(Object.entries(switches).filter(([, on]) => !on));
      await updateProfile({
        ...draftFromValues(values, { employmentAnswered }),
        ...(profile && Object.keys(off).length > 0 && sectionSwitchUpdate(profile, off)),
        introsSeen: introsSeenWith(profile, "setup"),
      });
      void navigate(accountsOpen ? SAVE_AND_EXIT_PATH : SAVE_AND_EXIT_PATH_ACCOUNTS_CLOSED);
    } catch {
      setError(SAVE_AND_EXIT_ERROR);
      setIsSaving(false);
    }
  };

  return { saveAndExit, isSaving, error };
}

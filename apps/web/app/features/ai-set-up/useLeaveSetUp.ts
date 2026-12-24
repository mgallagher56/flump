import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { HEADER } from "@flump/copy/onboarding";
import type { OnboardingProfilePatch } from "@flump/finance-engine/onboarding";
import { useState } from "react";
import { useNavigate } from "react-router";
import { hasSeenIntro, introsSeenWith } from "~/features/intro/introRoutes";
import { SAVE_AND_EXIT_ERROR } from "~/features/onboarding/draft";
import { useUserProfile } from "~/hooks/useUserProfile";
import { forgetAiSetUpVisit } from "./aiSetUpVisit";
import type { AiSetUpExit } from "./components/AiSetUpFrame/AiSetUpFrame";

const NOTHING_TYPED: OnboardingProfilePatch = {};

export function useLeaveSetUp(isLater = false, typed = NOTHING_TYPED): AiSetUpExit {
  const navigate = useNavigate();
  const { profile, updateProfile } = useUserProfile();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    if (isSaving) {
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const change = {
        ...typed,
        ...(!hasSeenIntro(profile, "setup") && { introsSeen: introsSeenWith(profile, "setup") }),
      };
      if (!isLater && Object.keys(change).length > 0) {
        await updateProfile(change, { reload: false });
      }
    } catch {
      setError(SAVE_AND_EXIT_ERROR);
      setIsSaving(false);
      return;
    }
    await navigate("/");
    forgetAiSetUpVisit();
  };

  return {
    label: isLater ? AI_SET_UP.close : HEADER.saveAndExit,
    onExit: () => void leave(),
    isSaving,
    error,
  };
}

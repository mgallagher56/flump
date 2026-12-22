import { SAVE } from "@flump/copy/settings";
import { useRef, useState } from "react";
import { useSaveProfile } from "../../data/profile";
import { tourProfileUpdate } from "./introProfile";
import type { IntroProfile, SwitchChoices } from "./introProfile";

/**
 * Skip and Start for the tour (web's `useFinishTour`): one profile save with the version read
 * (`If-Match`), the tour as seen and the switches as the screen left them. The answer is written into
 * the one profile query, so set-up shows in the tour's place at once. A refused save says so (web's
 * words) and the tour stays, to try again.
 */
export function useFinishTour(profile: IntroProfile | null | undefined) {
  const save = useSaveProfile();
  const [saving, setSaving] = useState(false);
  // A ref, not the state: two taps in one frame both see the state's old value.
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async (choices: SwitchChoices | null) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(null);
    const result = await save(tourProfileUpdate(profile, choices));
    inFlight.current = false;
    setSaving(false);
    if (result === "conflict") {
      setError(SAVE.conflict);
    } else if (result === "failed") {
      setError(SAVE.failed);
    }
  };

  return {
    saving,
    error,
    skip: () => void finish(null),
    start: (choices: SwitchChoices) => void finish(choices),
  };
}

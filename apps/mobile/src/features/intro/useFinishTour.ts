import type { SettingsSwitchKey, SetupPickKey } from "@flump/api-contract";
import { SAVE } from "@flump/copy/settings";
import { useRef, useState } from "react";
import type { RolloutFeatures } from "../../data/features";
import { useSaveProfile } from "../../data/profile";
import { tourProfileUpdate } from "./introProfile";
import type { IntroProfile } from "./introProfile";

/**
 * Skip and Start for the tour (web's `useFinishTour`): one profile save with the version read
 * (`If-Match`), the tour as seen and the switches as the question left them. The answer is written
 * into the one profile query, so set-up shows in the tour's place at once. A refused save says so
 * (web's words) and the tour stays, to try again.
 *
 * `goStraightTo` saves the same way, then opens the one area picked. `leaving` holds the tour in
 * place from that press on, so set-up never flashes in while the area opens. `onGoStraightTo` says
 * whether it opened: with another page in front it does not, and set-up is there to come back to.
 */
export function useFinishTour(
  profile: IntroProfile | null | undefined,
  features: RolloutFeatures,
  onGoStraightTo: (area: SettingsSwitchKey) => boolean,
) {
  const save = useSaveProfile();
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // A ref, not the state: two taps in one frame both see the state's old value.
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const end = async (
    picks: ReadonlyArray<SetupPickKey>,
    tickedAtStart: ReadonlyArray<SetupPickKey>,
    area: SettingsSwitchKey | null,
  ) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setLeaving(area !== null);
    setError(null);
    const result = await save(
      tourProfileUpdate(profile, features, picks, tickedAtStart, area !== null),
    );
    // Once the area opens the guard stays set: this screen is leaving, so a late tap saves nothing.
    if (area && (result === "saved" || result === "kept") && onGoStraightTo(area)) {
      return;
    }
    inFlight.current = false;
    setSaving(false);
    setLeaving(false);
    if (result === "conflict") {
      setError(SAVE.conflict);
    } else if (result === "failed") {
      setError(SAVE.failed);
    }
  };

  return {
    saving,
    error,
    leaving,
    finish: (picks: ReadonlyArray<SetupPickKey>, tickedAtStart: ReadonlyArray<SetupPickKey>) =>
      void end(picks, tickedAtStart, null),
    goStraightTo: (
      area: SettingsSwitchKey,
      picks: ReadonlyArray<SetupPickKey>,
      tickedAtStart: ReadonlyArray<SetupPickKey>,
    ) => void end(picks, tickedAtStart, area),
  };
}

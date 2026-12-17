import { isIntroKey } from "@flump/api-contract";
import { useCallback, useContext } from "react";
import { useProfile, useSaveProfile } from "../../data/profile";
import { ShellContext } from "../../navigation/shell";

/**
 * What a page's first-visit intro (`SectionIntro`) reads and saves: the switches and intros seen
 * from the one profile query the page already has, and a save of the intros seen with the
 * version read (`If-Match`), kept on the phone while offline as every profile change is. Until the
 * profile is read nothing is due, so the intro never shows for a moment by mistake; nor from an
 * older backend with no `introsSeen`, which could not keep it as seen.
 */
export function useSectionIntroProfile() {
  const offline = useContext(ShellContext)?.offline ?? false;
  const profile = useProfile({ enabled: !offline });
  const save = useSaveProfile();
  const onSeen = useCallback(
    // Only the keys this app knows: the contract refuses any other.
    // The save settles as a status and never throws; a refused one shows the intro again next visit.
    (introsSeen: Array<string>) => {
      void save({ introsSeen: introsSeen.filter(isIntroKey) });
    },
    [save],
  );
  const data = profile.data;
  return {
    ready: Array.isArray(data?.introsSeen),
    enabledPages: data?.enabledPages,
    introsSeen: data?.introsSeen,
    onSeen,
  };
}

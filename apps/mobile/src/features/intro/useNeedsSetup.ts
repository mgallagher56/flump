import { canUseBeforeSetup, FEATURE_KEYS, isSetUpDue } from "@flump/api-contract";
import { useFeatures } from "../../data/features";
import type { AppProfile } from "../../data/profile";
import { hasSeenIntro } from "./introProfile";

/**
 * Whether a person has to set up Flump before a page about their figures can open: no profile yet,
 * or set-up due, so neither finished nor left with "Save and exit" (web's `homeRedirectFor`). Someone who picked only an area that needs no
 * figures, and still has it open, is let in; Home then offers the way back to set-up. The area was
 * open when they picked it, so while the open areas are not known (still being read, or the read
 * failed) they are let in too, rather than shown set-up in Home's place. False while the profile is
 * not read yet: the page shows its own loading.
 */
export function useNeedsSetup(profile: AppProfile | null | undefined): boolean {
  const due = profile === null || isSetUpDue(profile);
  // The open areas decide only for someone with such an area switched on, so nobody else waits on
  // them or reads them here.
  const mayStart = due && hasSeenIntro(profile, "tour") && canUseBeforeSetup(profile, FEATURE_KEYS);
  const features = useFeatures({ enabled: mayStart });
  return due && !(mayStart && canUseBeforeSetup(profile, features ?? FEATURE_KEYS));
}

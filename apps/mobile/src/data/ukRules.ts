import { usesUkRules } from "@flump/api-contract";
import { useProfile } from "./profile";

/**
 * Whether UK rules and UK names apply to this person, from the country on their profile. Until the
 * profile is read it is the UK, as everyone was before other countries. `enabled: false` (offline)
 * reads only what is cached.
 */
export const useUkRules = (options: { enabled?: boolean } = {}): boolean =>
  usesUkRules(useProfile(options).data?.country);

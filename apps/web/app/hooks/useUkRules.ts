import { usesUkRules } from "@flump/api-contract";
import { useSavedProfile } from "./useUserProfile";

/** Whether UK rules and UK names apply to this person, from the country on their profile. */
export const useUkRules = (): boolean => usesUkRules(useSavedProfile().country);

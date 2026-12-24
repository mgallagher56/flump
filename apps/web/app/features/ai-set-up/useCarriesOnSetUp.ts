import { isAiSetUpOpen } from "@flump/api-contract";
import { isSetupUnfinished } from "~/features/intro/introRoutes";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import { useAiSetUpVisit } from "./aiSetUpVisit";

export function useCameFromSetUp(): boolean {
  const isOpen = isAiSetUpOpen(useRolloutFeatures());
  const { profile } = useUserProfile();
  const visit = useAiSetUpVisit(profile.userId);
  return isOpen && visit?.agreed === true;
}

export function useCarriesOnSetUp(): boolean {
  const isOpen = isAiSetUpOpen(useRolloutFeatures());
  const { profile } = useUserProfile();
  return useCameFromSetUp() || (isOpen && isSetupUnfinished(profile));
}

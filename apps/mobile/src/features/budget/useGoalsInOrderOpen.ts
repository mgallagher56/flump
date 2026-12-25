import { isPageEnabled } from "@flump/api-contract";
import { useFeatures } from "../../data/features";
import { useProfile } from "../../data/profile";

export function useGoalsInOrderOpen(): boolean {
  const features = useFeatures() ?? [];
  const enabledPages = useProfile().data?.enabledPages ?? null;
  return (
    features.includes("yearPlan") &&
    features.includes("goalsInOrder") &&
    isPageEnabled(enabledPages, "budget")
  );
}

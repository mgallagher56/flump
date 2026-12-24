import { leftOutAnswers, usesUkRules } from "@flump/api-contract";
import type { LeftOutAnswer } from "@flump/api-contract";
import { leftOutProfileUpdate, NO_LEFT_OUT_VALUES } from "@flump/finance-engine/onboarding";
import type { LeftOutValues, OnboardingProfilePatch } from "@flump/finance-engine/onboarding";
import { useState } from "react";
import { parseOnboardingProfile } from "../../data/profile";

export interface UseLeftOutResult {
  asks: ReadonlyArray<LeftOutAnswer>;
  typed: LeftOutValues;
  ukRules: boolean;
  change: (patch: Partial<LeftOutValues>) => void;
  hold: () => void;
  draft: () => OnboardingProfilePatch;
}

export function useLeftOut(profile: unknown): UseLeftOutResult {
  const saved = parseOnboardingProfile(profile);
  const ukRules = usesUkRules(saved?.country);
  const [held, setHeld] = useState<ReadonlyArray<LeftOutAnswer> | null>(null);
  const [all, setAll] = useState<LeftOutValues>(NO_LEFT_OUT_VALUES);
  const asks = held ?? leftOutAnswers(saved);
  const typed: LeftOutValues = {
    age: asks.includes("age") ? all.age : null,
    grossSalary: asks.includes("salary") ? all.grossSalary : null,
    monthlyTakeHome: asks.includes("takeHome") ? all.monthlyTakeHome : null,
    taxRegion: asks.includes("region") ? all.taxRegion : null,
  };
  return {
    asks,
    typed,
    ukRules,
    change: (patch) => setAll((now) => ({ ...now, ...patch })),
    hold: () => setHeld(asks),
    draft: () => leftOutProfileUpdate(typed, ukRules),
  };
}

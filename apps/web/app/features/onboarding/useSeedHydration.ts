import { hydrateBaselineFromSeed, readOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload } from "@flump/finance-engine";
import { useEffect, useState } from "react";
import { ownsHome } from "./types";
import type { OnboardingValues } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

const seedCarriesNumbers = (seed: OnboardingSeedPayload) =>
  Boolean(seed.annualIncome || seed.annualGrossSalary || seed.initialCashSavings !== undefined);

/**
 * Pure part: the fields a fresh seed fills in. Only fields the seed actually carries are filled;
 * everything else stays unknown.
 */
export function valuesFromSeed(parsed: OnboardingSeedPayload): Partial<OnboardingValues> {
  const hydrated = hydrateBaselineFromSeed(parsed);
  const patch: Partial<OnboardingValues> = {};
  if (parsed.annualIncome || parsed.annualGrossSalary) {
    patch.grossSalary = hydrated.annualGrossSalary;
  }
  // The engine stands in an age, cash and a pension pot when a seed has none (`profile.ts`), so each
  // is read only when the seed carries it: no stand-in reads as the person's own figure.
  if (parsed.age !== undefined && hydrated.age) {
    patch.age = hydrated.age;
  }
  if (hydrated.employmentStatus === "SELF_EMPLOYED") {
    patch.employmentType = "self-employed";
  }
  if (parsed.pensionContributionPct !== undefined) {
    patch.pensionPercent = hydrated.pensionContributionPct;
  }
  if (parsed.isSalarySacrifice !== undefined || parsed.salarySacrifice !== undefined) {
    patch.isSalarySacrifice = hydrated.isSalarySacrifice;
  }
  const carriesCash = parsed.totalCashSavings ?? parsed.initialCashSavings;
  if (carriesCash !== undefined && hydrated.totalCashSavings > 0) {
    patch.cashSavings = hydrated.totalCashSavings;
  }
  const carriesPot = parsed.totalPensionPot ?? parsed.initialInvestments;
  if (carriesPot !== undefined && hydrated.totalPensionPot > 0) {
    patch.pensionPot = hydrated.totalPensionPot;
  }
  patch.mortgageBalance = hydrated.mortgageBalance > 0 ? hydrated.mortgageBalance : null;
  // Housing comes only from what the seed says; with no answer it stays unanswered, never renting.
  const HOUSING = {
    RENTING: "renting",
    MORTGAGE: "mortgage",
    OWN_OUTRIGHT: "own_outright",
    LIVING_WITH_FAMILY: "living_with_family",
  } as const;
  if (hydrated.housingStatus) {
    patch.housingStatus = HOUSING[hydrated.housingStatus];
  }
  if (ownsHome(patch.housingStatus ?? null)) {
    patch.propertyValue = hydrated.propertyValue > 0 ? hydrated.propertyValue : null;
  }
  patch.unsecuredDebt = hydrated.totalUnsecuredDebt > 0 ? hydrated.totalUnsecuredDebt : null;
  // As above: the engine stands in a housing cost and other spending too.
  if (parsed.monthlyHousingCost !== undefined && hydrated.monthlyHousingCost > 0) {
    patch.monthlyHousingCost = hydrated.monthlyHousingCost;
  }
  if (parsed.monthlyOtherOutgoings !== undefined && hydrated.monthlyOtherOutgoings > 0) {
    patch.monthlyOtherOutgoings = hydrated.monthlyOtherOutgoings;
  }
  return patch;
}

/** Reads the tools/calculators seed once on mount and hands fresh numbers to `apply`. */
export function useSeedHydration(apply: (patch: Partial<OnboardingValues>) => void) {
  const [seed, setSeed] = useState<OnboardingSeedPayload | null>(null);
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    try {
      const parsed = readOnboardingSeed();
      if (!parsed) {
        return;
      }
      const isFresh = Date.now() - (parsed.timestamp || 0) < DAY_MS;
      const carriesNumbers = seedCarriesNumbers(parsed);
      const carriesChoices = Boolean(parsed.inferredModules?.length || parsed.inferredStage);
      if (isFresh && (carriesNumbers || carriesChoices)) {
        setSeed(parsed);
        setShowBanner(true);
      }
      if (isFresh && carriesNumbers) {
        apply(valuesFromSeed(parsed));
      }
    } catch (error) {
      console.error("Failed to read onboarding seed:", error);
    }
  }, []);

  return {
    seed,
    showBanner,
    dismissBanner: () => setShowBanner(false),
    seedHasNumbers: Boolean(seed && seedCarriesNumbers(seed)),
  };
}

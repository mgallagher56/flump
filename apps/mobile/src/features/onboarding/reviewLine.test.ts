import { INITIAL_VALUES } from "@flump/finance-engine/onboarding";
import type { OnboardingValues, StepId } from "@flump/finance-engine/onboarding";
import { reviewLine } from "./reviewLine";

const line = (step: StepId, given: Partial<OnboardingValues>) =>
  reviewLine(step, { ...INITIAL_VALUES, ...given });

describe("reviewLine", () => {
  it("lists each answer given, in a few words", () => {
    expect(line("income", { grossSalary: 32_000, taxRegion: "ENGLAND", age: 34 })).toBe(
      "£32,000 a year, employed, England, age 34",
    );
    expect(
      line("housing", {
        housingStatus: "mortgage",
        monthlyHousingCost: 900,
        propertyValue: 250_000,
        mortgageBalance: 180_000,
        monthlyOtherOutgoings: 400,
      }),
    ).toBe(
      "Paying a mortgage, £900 a month, home worth £250,000, £180,000 left on the mortgage, £400 other spending",
    );
    expect(line("savings", { cashSavings: 5000, pensionPercent: 5, unsecuredDebt: 1200 })).toBe(
      "£5,000 saved, 5% pension contribution, £1,200 owed",
    );
  });

  it("keeps a typed 0, since it is an answer", () => {
    expect(line("savings", { unsecuredDebt: 0 })).toBe("£0 owed");
  });

  it("is null when nothing was answered", () => {
    expect(line("housing", {})).toBeNull();
    expect(line("savings", {})).toBeNull();
    expect(line("income", {})).toBeNull();
  });
});

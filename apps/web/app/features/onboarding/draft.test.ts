// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { draftFromValues, valuesFromProfile } from "./draft";
import { INITIAL_VALUES } from "./types";
import type { OnboardingValues } from "./types";

const v = (patch: Partial<OnboardingValues>): OnboardingValues => ({ ...INITIAL_VALUES, ...patch });

describe("draftFromValues", () => {
  it("keeps only the answers given and never marks setup finished", () => {
    const draft = draftFromValues(v({ grossSalary: 45_000, taxRegion: "SCOTLAND" }));
    expect(draft).toEqual({
      annualSalary: 45_000,
      taxRegion: "SCOTLAND",
    });
    expect(draft).not.toHaveProperty("onboardingCompleted");
    expect(draft).not.toHaveProperty("housingStatus");
  });

  it("sends how the person earns only when they answered it", () => {
    // Untouched: a saved "other" on the profile must not be overwritten by the form default.
    expect(draftFromValues(v({}))).not.toHaveProperty("employmentType");
    expect(
      draftFromValues(v({ employmentType: "employed" }), { employmentAnswered: true }),
    ).toEqual({ employmentType: "employed" });
    expect(
      draftFromValues(v({ employmentType: "self-employed" }), { employmentAnswered: true }),
    ).toEqual({ employmentType: "self-employed" });
  });

  it("saves living with family with a £0 amount", () => {
    const draft = draftFromValues(
      v({ housingStatus: "living_with_family", monthlyHousingCost: 0 }),
    );
    expect(draft.housingStatus).toBe("living_with_family");
    expect(draft.monthlyHousingCost).toBe(0);
  });
});

describe("valuesFromProfile", () => {
  it("starts empty with no profile, and for someone who has finished setup", () => {
    expect(valuesFromProfile(null)).toEqual(INITIAL_VALUES);
    expect(valuesFromProfile({ onboardingCompleted: true, annualSalary: 50_000 })).toEqual(
      INITIAL_VALUES,
    );
  });

  it("picks up saved answers and leaves housing unanswered when none is saved", () => {
    const values = valuesFromProfile({
      onboardingCompleted: false,
      annualSalary: 52_000,
      taxRegion: "WALES",
      housingStatus: null,
    });
    expect(values.grossSalary).toBe(52_000);
    expect(values.taxRegion).toBe("WALES");
    expect(values.housingStatus).toBeNull();
  });

  it("round-trips a draft from outside the UK, where take-home pay is typed", () => {
    const start = v({
      incomeMode: "net",
      monthlyTakeHome: 2400,
      housingStatus: "living_with_family",
      monthlyHousingCost: 150,
      monthlyOtherOutgoings: 700,
    });
    const back = valuesFromProfile({
      onboardingCompleted: false,
      country: "IE",
      ...draftFromValues(start),
    });
    expect(back).toMatchObject({
      incomeMode: "net",
      monthlyTakeHome: 2400,
      housingStatus: "living_with_family",
      monthlyHousingCost: 150,
      monthlyOtherOutgoings: 700,
    });
  });
});

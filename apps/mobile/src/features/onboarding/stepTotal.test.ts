import { LIVE_SUMMARY, SETUP_TOTAL } from "@flump/copy/onboarding";
import { deriveOnboardingSummary, INITIAL_VALUES } from "@flump/finance-engine/onboarding";
import type { OnboardingValues, StepId } from "@flump/finance-engine/onboarding";
import { stepTotal } from "./stepTotal";

const PAID: Partial<OnboardingValues> = { grossSalary: 32_000, taxRegion: "ENGLAND" };

const totalFor = (step: StepId, given: Partial<OnboardingValues>) => {
  const values = { ...INITIAL_VALUES, ...given };
  return stepTotal(step, values, deriveOnboardingSummary(values, { taxYear: "2026/27" }));
};
const amounts = (total: ReturnType<typeof stepTotal>) =>
  total.parts.map(({ kind, value }) => [kind, Math.round(value)]);

describe("stepTotal", () => {
  it.each(["income", "housing", "savings", "review"] as const)(
    "%s: nothing typed is not known, never 0",
    (step) => {
      expect(totalFor(step, {})).toMatchObject({ value: null, parts: [], notes: [] });
    },
  );

  // £32,000 in England, 2026/27: income tax (32,000 - 12,570) at 20% is 3,886 a year, 324 a month;
  // National Insurance on the same 19,430 at 8% is 1,554, 130 a month. 2,667 - 324 - 130 = 2,213.
  it("income: take-home pay, with what comes off it", () => {
    const total = totalFor("income", PAID);
    expect(total).toMatchObject({ label: SETUP_TOTAL.takeHome, estimated: true });
    expect(Math.round(total.value ?? 0)).toBe(2213);
    expect(amounts(total)).toEqual([
      ["kept", 2213],
      ["tax", 454],
    ]);
    expect(total.notes).not.toContain(LIVE_SUMMARY.regionAssumption);
  });

  it("income: says which rates it stands on until a tax region is chosen", () => {
    expect(totalFor("income", { grossSalary: 32_000 }).notes).toContain(
      LIVE_SUMMARY.regionAssumption,
    );
  });

  it("income: a typed take-home is not an estimate and has nothing to break down", () => {
    expect(
      totalFor("income", { incomeMode: "net", monthlyTakeHome: 2700, taxRegion: "ENGLAND" }),
    ).toMatchObject({ value: 2700, estimated: false, typed: true, parts: [] });
  });

  it("housing: what is left once the home and other spending are paid", () => {
    const total = totalFor("housing", {
      ...PAID,
      housingStatus: "renting",
      monthlyHousingCost: 850,
      monthlyOtherOutgoings: 900,
    });
    expect(total.label).toBe(SETUP_TOTAL.leftOver);
    expect(Math.round(total.value ?? 0)).toBe(463);
    expect(amounts(total)).toEqual([
      ["home", 850],
      ["other", 900],
      ["kept", 463],
    ]);
  });

  it("housing: spending more than comes in reads as short, never a minus figure", () => {
    const total = totalFor("housing", {
      ...PAID,
      housingStatus: "renting",
      monthlyHousingCost: 1500,
      monthlyOtherOutgoings: 900,
    });
    expect(total.label).toBe(SETUP_TOTAL.short);
    expect(Math.round(total.value ?? 0)).toBe(187);
    expect(total.notes).toContain(SETUP_TOTAL.shortLine("£2,213", "£2,400"));
    expect(total.parts.some(({ kind }) => kind === "kept")).toBe(false);
  });

  it("savings: net worth, what is had against what is owed", () => {
    const total = totalFor("savings", { cashSavings: 5000, unsecuredDebt: 1200 });
    expect(total).toMatchObject({ value: 3800, compared: true, estimated: false });
    expect(amounts(total)).toEqual([
      ["kept", 5000],
      ["owed", 1200],
    ]);
  });

  it("savings: says how much of it is the home, and while its mortgage is not known", () => {
    const home = { housingStatus: "mortgage", propertyValue: 250_000 } as const;
    expect(totalFor("savings", home).notes).toEqual([
      SETUP_TOTAL.homeCounted("£250,000", false),
      SETUP_TOTAL.mortgageMissing,
    ]);
    expect(totalFor("savings", { ...home, mortgageBalance: 180_000 }).notes).toEqual([
      "Includes £70,000 for your home, after its mortgage.",
    ]);
    expect(totalFor("savings", { cashSavings: 5000 }).notes).toEqual([]);
  });

  it.each(["housing", "review"] as const)(
    "%s: shows the pay until some spending is known, never all of it as left over",
    (step) => {
      expect(totalFor(step, PAID).label).toBe(SETUP_TOTAL.takeHome);
      expect(totalFor(step, { ...PAID, housingStatus: "renting" }).label).toBe(
        SETUP_TOTAL.takeHome,
      );
      expect(totalFor(step, { ...PAID, monthlyHousingCost: 0 }).label).toBe(SETUP_TOTAL.leftOver);
    },
  );

  it("review: what is left over keeps the pay's own notes", () => {
    const given = { ...PAID, monthlyHousingCost: 850, pensionPercent: 5 };
    const [note] = totalFor("income", given).notes;
    expect(note).toBeDefined();
    expect(totalFor("review", given).notes).toContain(note);
  });
});

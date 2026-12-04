import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  DEFAULT_FINANCIAL_BASELINE,
  decodeSeedPayload,
  encodeSeedPayload,
  financialBaselineToUserProfileUpdate,
  hydrateBaselineFromSeed,
  InMemoryProfileAdapter,
  normalizeEmploymentStatus,
  normalizeHousingStatus,
  normalizeStudentLoanPlan,
  scrambleSeedLegacy,
  userProfileToFinancialBaseline,
  userProfileToSavedBaseline,
} from "./profile.js";
import type { FinancialBaseline, OnboardingSeedPayload } from "./types.js";

describe("profile domain module", () => {
  describe("normalization helpers", () => {
    it("normalizes student loan plan variants", () => {
      expect(normalizeStudentLoanPlan("plan1")).toBe("PLAN_1");
      expect(normalizeStudentLoanPlan("PLAN_2")).toBe("PLAN_2");
      expect(normalizeStudentLoanPlan("plan 4")).toBe("PLAN_4");
      expect(normalizeStudentLoanPlan("plan5")).toBe("PLAN_5");
      expect(normalizeStudentLoanPlan("postgrad")).toBe("POSTGRAD");
      expect(normalizeStudentLoanPlan("unknown")).toBe("NONE");
      expect(normalizeStudentLoanPlan(null)).toBe("NONE");
    });

    it("normalizes employment status", () => {
      expect(normalizeEmploymentStatus("employed")).toBe("PAYE");
      expect(normalizeEmploymentStatus("self-employed")).toBe("SELF_EMPLOYED");
      expect(normalizeEmploymentStatus("paye", false)).toBe("PAYE");
      expect(normalizeEmploymentStatus(undefined, true)).toBe("SELF_EMPLOYED");
      expect(normalizeEmploymentStatus("other")).toBe("OTHER");
    });

    it("normalizes housing status", () => {
      expect(normalizeHousingStatus("mortgage")).toBe("MORTGAGE");
      expect(normalizeHousingStatus("own_outright")).toBe("OWN_OUTRIGHT");
      expect(normalizeHousingStatus("renting")).toBe("RENTING");
      expect(normalizeHousingStatus(undefined, 200_000)).toBe("MORTGAGE");
      expect(normalizeHousingStatus("living_with_family")).toBe("LIVING_WITH_FAMILY");
      // Not answered stays not answered: never presumed to be renting.
      expect(normalizeHousingStatus(undefined, 0)).toBeUndefined();
      expect(normalizeHousingStatus(null, 0)).toBeUndefined();
    });

    it("never presumes renting or a rent figure when housing status is not answered", () => {
      const baseline = userProfileToFinancialBaseline({ housingStatus: null });
      expect(baseline.housingStatus).toBeUndefined();
      expect(baseline.monthlyHousingCost).toBe(0);
      expect(financialBaselineToUserProfileUpdate(baseline).housingStatus).toBeNull();
    });

    it("round-trips living with family or friends with an optional amount", () => {
      const none = userProfileToFinancialBaseline({ housingStatus: "living_with_family" });
      expect(none.housingStatus).toBe("LIVING_WITH_FAMILY");
      expect(none.monthlyHousingCost).toBe(0);
      const paying = userProfileToFinancialBaseline({
        housingStatus: "living_with_family",
        monthlyHousingCost: 250,
      });
      expect(paying.monthlyHousingCost).toBe(250);
      expect(financialBaselineToUserProfileUpdate(paying).housingStatus).toBe("living_with_family");
    });
  });

  describe("userProfileToFinancialBaseline", () => {
    it("leaves propertyValue at 0 when the home value is unknown, never inventing one", () => {
      const baseline = userProfileToFinancialBaseline({
        userId: "user_123",
        housingStatus: "mortgage",
        mortgageBalance: 200_000,
      } as never);
      expect(baseline.propertyValue).toBe(0);
    });

    it("maps user profile fields to baseline with STAGE_2_BUFFER_BUILD default", () => {
      const baseline = userProfileToFinancialBaseline({
        userId: "user_123",
        annualSalary: 55_000,
        age: 35,
        employmentType: "employed",
        housingStatus: "mortgage",
        mortgageBalance: 180_000,
        monthlyHousingCost: 950,
        totalCashSavings: 12_000,
        totalPensionPot: 30_000,
        pensionPercent: 6,
        pensionEmployerPercent: 4,
        isSalarySacrifice: true,
        studentLoanPlan: "plan2",
      });

      expect(baseline.userId).toBe("user_123");
      expect(baseline.annualGrossSalary).toBe(55_000);
      expect(baseline.age).toBe(35);
      expect(baseline.employmentStatus).toBe("PAYE");
      expect(baseline.housingStatus).toBe("MORTGAGE");
      expect(baseline.mortgageBalance).toBe(180_000);
      expect(baseline.monthlyHousingCost).toBe(950);
      expect(baseline.studentLoanPlan).toBe("PLAN_2");
      expect(baseline.financialStage).toBe("STAGE_2_BUFFER_BUILD");
    });

    it("assigns STAGE_1_DEBT_RECOVERY when totalUnsecuredDebt > 0", () => {
      const baseline = userProfileToFinancialBaseline({
        annualSalary: 40_000,
        totalUnsecuredDebt: 4500,
      });
      expect(baseline.financialStage).toBe("STAGE_1_DEBT_RECOVERY");
    });

    it("assigns STAGE_3_WEALTH_OPTIMIZE when annualSalary >= 100k and no unsecured debt", () => {
      const baseline = userProfileToFinancialBaseline({
        annualSalary: 125_000,
        totalUnsecuredDebt: 0,
      });
      expect(baseline.financialStage).toBe("STAGE_3_WEALTH_OPTIMIZE");
    });

    it("normalizes 'savings' module in enabledPages to 'accounts'", () => {
      const baseline = userProfileToFinancialBaseline({
        enabledPages: ["budget", "savings", "tax"],
      });
      expect(baseline.enabledModules).toContain("accounts");
      expect(baseline.enabledModules).toContain("budget");
      expect(baseline.enabledModules).toContain("tax");
      expect(baseline.enabledModules).not.toContain("savings");
    });
  });

  describe("financialBaselineToUserProfileUpdate", () => {
    it("converts baseline back to user profile updates", () => {
      const baseline: FinancialBaseline = {
        ...DEFAULT_FINANCIAL_BASELINE,
        userId: "u1",
        annualGrossSalary: 72_000,
        employmentStatus: "SELF_EMPLOYED",
        housingStatus: "MORTGAGE",
        mortgageBalance: 240_000,
        totalCashSavings: 15_000,
        pensionContributionPct: 7,
      };

      const update = financialBaselineToUserProfileUpdate(baseline);
      expect(update.annualSalary).toBe(72_000);
      expect(update.employmentType).toBe("self-employed");
      expect(update.housingStatus).toBe("mortgage");
      expect(update.mortgageBalance).toBe(240_000);
      expect(update.hasMortgage).toBe(true);
      expect(update.totalCashSavings).toBe(15_000);
      expect(update.pensionPercent).toBe(7);
    });
  });

  describe("hydrateBaselineFromSeed", () => {
    it("hydrates debt recovery seed accurately", () => {
      const seed: OnboardingSeedPayload = {
        mode: "DEBT",
        annualIncome: 34_000,
        totalUnsecuredDebt: 6500,
        inferredModules: ["debt", "budget"],
        timestamp: Date.now(),
      };

      const baseline = hydrateBaselineFromSeed(seed, "debt_user");
      expect(baseline.userId).toBe("debt_user");
      expect(baseline.annualGrossSalary).toBe(34_000);
      expect(baseline.totalUnsecuredDebt).toBe(6500);
      expect(baseline.financialStage).toBe("STAGE_1_DEBT_RECOVERY");
      expect(baseline.enabledModules).toEqual(["debt", "budget"]);
    });

    it("hydrates wealth optimize seed accurately", () => {
      const seed: OnboardingSeedPayload = {
        mode: "WEALTH",
        annualGrossSalary: 110_000,
        inferredModules: ["forecast", "pension", "tax"],
        timestamp: Date.now(),
      };

      const baseline = hydrateBaselineFromSeed(seed, "wealth_user");
      expect(baseline.annualGrossSalary).toBe(110_000);
      expect(baseline.financialStage).toBe("STAGE_3_WEALTH_OPTIMIZE");
      expect(baseline.enabledModules).toEqual(["forecast", "pension", "tax"]);
    });
  });

  describe("seed payload codec", () => {
    const payload: OnboardingSeedPayload = {
      mode: "WEALTH",
      annualGrossSalary: 85_000,
      totalCashSavings: 20_000,
      inferredModules: ["budget", "forecast"],
      timestamp: 1_710_000_000_000,
    };

    it("encodes and decodes URL-safe base64 correctly", () => {
      const encoded = encodeSeedPayload(payload);
      expect(typeof encoded).toBe("string");
      expect(encoded).not.toContain("+");
      expect(encoded).not.toContain("/");
      expect(encoded).not.toContain("=");

      const decoded = decodeSeedPayload(encoded);
      expect(decoded).toEqual(payload);
    });

    it("decodes legacy XOR-scrambled base64 payloads", () => {
      const legacyScrambled = scrambleSeedLegacy(JSON.stringify(payload));
      const decoded = decodeSeedPayload(legacyScrambled);
      expect(decoded).toEqual(payload);
    });

    it("decodes raw JSON string", () => {
      const rawJson = JSON.stringify(payload);
      const decoded = decodeSeedPayload(rawJson);
      expect(decoded).toEqual(payload);
    });

    it("decodes URL-encoded JSON string", () => {
      const urlEncoded = encodeURIComponent(JSON.stringify(payload));
      const decoded = decodeSeedPayload(urlEncoded);
      expect(decoded).toEqual(payload);
    });

    describe("non-ASCII text on each runtime's encoder", () => {
      // `{"mode":"£"}` is 13 UTF-8 bytes: 7b 22 6d 6f 64 65 22 3a 22 c2 a3 22 7d ("£" is c2 a3).
      // Base64 of those bytes is "eyJtb2RlIjoiwqMifQ==", so the URL-safe form drops the "==".
      // Legacy: each byte XOR 0x5f (c2 a3 becomes 9d fc, read as "nfx"), then base64.
      const seed = { mode: "£" };
      const json = '{"mode":"£"}';
      const canonical = "eyJtb2RlIjoiwqMifQ";
      const legacy = "JH0yMDs6fWV9nfx9Ig==";

      afterEach(() => vi.unstubAllGlobals());

      it("encodes and decodes through Buffer (Node)", () => {
        expect(encodeSeedPayload(seed)).toBe(canonical);
        expect(decodeSeedPayload(canonical)).toEqual(seed);
      });

      it("encodes and decodes through btoa and atob where there is no Buffer", () => {
        vi.stubGlobal("Buffer", undefined);
        expect(encodeSeedPayload(seed)).toBe(canonical);
        expect(decodeSeedPayload(canonical)).toEqual(seed);
      });

      it("scrambles and unscrambles the legacy pair through btoa and atob", () => {
        vi.stubGlobal("Buffer", undefined);
        expect(scrambleSeedLegacy(json)).toBe(legacy);
        expect(decodeSeedPayload(legacy)).toEqual(seed);
      });

      it("scrambles and unscrambles the legacy pair through Buffer where there is no btoa", () => {
        vi.stubGlobal("btoa", undefined);
        vi.stubGlobal("atob", undefined);
        expect(scrambleSeedLegacy(json)).toBe(legacy);
        expect(decodeSeedPayload(legacy)).toEqual(seed);
      });
    });

    it("returns null safely on invalid or corrupt input without throwing", () => {
      expect(decodeSeedPayload("")).toBeNull();
      expect(decodeSeedPayload(null)).toBeNull();
      expect(decodeSeedPayload(undefined)).toBeNull();
      expect(decodeSeedPayload("invalid_gibberish_12345!@#$")).toBeNull();
    });
  });

  describe("InMemoryProfileAdapter", () => {
    it("stores and retrieves baseline and seed", () => {
      const adapter = new InMemoryProfileAdapter();
      expect(adapter.getBaseline()).toBeNull();
      expect(adapter.getSeed()).toBeNull();

      adapter.saveBaseline(DEFAULT_FINANCIAL_BASELINE);
      expect(adapter.getBaseline()?.annualGrossSalary).toBe(45_000);

      const seed: OnboardingSeedPayload = {
        annualGrossSalary: 60_000,
        inferredModules: ["accounts"],
        timestamp: 1000,
      };
      adapter.saveSeed(seed);
      expect(adapter.getSeed()?.annualGrossSalary).toBe(60_000);

      adapter.clearSeed();
      expect(adapter.getSeed()).toBeNull();
    });
  });

  describe("E23 profile facts (D06, D07)", () => {
    it("maps the stored region; England, Wales and NI only when told, otherwise assumed", () => {
      expect(userProfileToFinancialBaseline({ taxRegion: "SCOTLAND" })).toMatchObject({
        ukRegion: "SCOTLAND",
        ukRegionAssumed: false,
      });
      expect(userProfileToFinancialBaseline({ taxRegion: "WALES" })).toMatchObject({
        ukRegion: "ENGLAND_NI_WALES",
        ukRegionAssumed: false,
      });
      expect(userProfileToFinancialBaseline({ taxRegion: null })).toMatchObject({
        ukRegion: "ENGLAND_NI_WALES",
        ukRegionAssumed: true,
      });
    });

    it("derives age from birth year, which wins over a legacy age", () => {
      const year = new Date().getFullYear();
      expect(userProfileToFinancialBaseline({ birthYear: year - 40, age: 25 }).age).toBe(40);
    });

    it("reads the stored plan list; an undergraduate plan wins over a postgraduate loan", () => {
      expect(userProfileToFinancialBaseline({ studentLoanPlans: [] }).studentLoanPlan).toBe("NONE");
      expect(
        userProfileToFinancialBaseline({ studentLoanPlans: ["POSTGRAD", "PLAN_2"] })
          .studentLoanPlan,
      ).toBe("PLAN_2");
      expect(
        userProfileToFinancialBaseline({ studentLoanPlans: ["POSTGRAD"] }).studentLoanPlan,
      ).toBe("POSTGRAD");
      expect(userProfileToFinancialBaseline({ studentLoanPlan: "PLAN_1" }).studentLoanPlan).toBe(
        "PLAN_1",
      );
    });
  });
});

describe("userProfileToFinancialBaseline tax year (AI-3, SA-8)", () => {
  afterEach(() => vi.useRealTimers());

  it("uses the tax year that applies today, never the 2025/26 default", () => {
    // 19 November 2026 falls between 6 April 2026 and 5 April 2027: tax year 2026/27.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T12:00:00Z"));
    expect(userProfileToFinancialBaseline({}).taxYear).toBe("2026/27");
    expect(userProfileToSavedBaseline({}).taxYear).toBe("2026/27");
  });
});

describe("userProfileToSavedBaseline (SA-2, AI-1, AI-2)", () => {
  it("invents no salary, age, pension rates, savings, pension pot or outgoings", () => {
    const baseline = userProfileToSavedBaseline({ userId: "u1", housingStatus: "renting" });
    // 0 is the baseline's "no salary known" (the web baseline uses the same), never 45,000.
    expect(baseline.annualGrossSalary).toBe(0);
    expect(baseline.age).toBeUndefined();
    // No contribution is assumed when none is saved, so nothing is added from an unsaved rate.
    expect(baseline.pensionContributionPct).toBe(0);
    expect(baseline.employerPensionMatchPct).toBe(0);
    expect(baseline.totalCashSavings).toBeUndefined();
    expect(baseline.totalPensionPot).toBeUndefined();
    expect(baseline.monthlyOtherOutgoings).toBeUndefined();
    // A renter with no saved housing cost: not known, not the 900 default.
    expect(baseline.monthlyHousingCost).toBeUndefined();
    expect(baseline.userId).toBe("u1");
    // The stand-in zeros are named, so the AI context pack can leave them out.
    expect(baseline.notSet).toEqual([
      "annualGrossSalary",
      "pensionContributionPct",
      "employerPensionMatchPct",
      "isSalarySacrifice",
    ]);
    // Slice 6: how the pension is paid is not set either, so it is named, not passed on as false.
    expect(baseline.isSalarySacrifice).toBe(false);
  });

  it("keeps every saved figure, a saved 0 included", () => {
    const year = new Date().getFullYear();
    const baseline = userProfileToSavedBaseline({
      annualSalary: 52_000,
      birthYear: year - 40,
      pensionPercent: 0,
      pensionEmployerPercent: 4,
      isSalarySacrifice: false,
      totalCashSavings: 0,
      totalPensionPot: 22_000,
      monthlyOtherOutgoings: 600,
      housingStatus: "renting",
      monthlyHousingCost: 1200,
    });
    expect(baseline).toMatchObject({
      annualGrossSalary: 52_000,
      age: 40,
      pensionContributionPct: 0,
      employerPensionMatchPct: 4,
      totalCashSavings: 0,
      totalPensionPot: 22_000,
      monthlyHousingCost: 1200,
    });
    expect(baseline).not.toHaveProperty("notSet");
    // The onboarding copy of other outgoings is not read (system audit leftovers, item 4): the
    // budget is the one home of spending, and the context pack carries it as budgetSummary.
    expect(baseline.monthlyOtherOutgoings).toBeUndefined();
  });

  it("keeps 0 housing cost for someone who neither rents nor pays a mortgage", () => {
    expect(userProfileToSavedBaseline({ housingStatus: "own_outright" }).monthlyHousingCost).toBe(
      0,
    );
  });
});

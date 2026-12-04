import { describe, expect, it } from "vite-plus/test";
import { calculateMonthlyMortgagePayment } from "../../mortgage.js";
import { PortfolioSnapshot } from "../../portfolio.js";
import type { RawAccount } from "../../portfolio.js";
import { UNREAD_MONTHLY_PAY_PARTS, UNREAD_TAKE_HOME_WORKINGS } from "../__fixtures__/workings.js";
import { figureKnown, figureUnknown, isFigureKnown } from "../figure.js";
import type { Figure } from "../figure.js";
import type { ProfileFacts } from "../input.js";
import {
  fixedRateEnd,
  MORTGAGE_ESTIMATE_NOTE,
  selectFixedRateEnds,
  selectHousingCost,
} from "./housing-cost.js";
import type { TakeHome } from "./take-home.js";

const facts = (over: Partial<ProfileFacts> = {}): ProfileFacts => ({
  annualSalary: 40_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: false,
  housingStatus: null,
  monthlyHousingCost: null,
  ...over,
});

const takeHome = (monthly: number): Figure<TakeHome> =>
  figureKnown<TakeHome>({
    basis: "worked-out",
    monthly,
    annual: monthly * 12,
    incomeTax: 0,
    nationalInsurance: 0,
    studentLoan: 0,
    pension: 0,
    taxYear: "2026/27",
    region: "ENGLAND_NI_WALES",
    monthlyParts: UNREAD_MONTHLY_PAY_PARTS,
    workings: UNREAD_TAKE_HOME_WORKINGS,
  });

const run = (profile: ProfileFacts, th: Figure<TakeHome>, accounts: Array<RawAccount> = []) =>
  selectHousingCost(profile, th, new PortfolioSnapshot(accounts, []), accounts);

const mortgage = (over: Partial<RawAccount> = {}): RawAccount => ({
  id: "m1",
  name: "Home mortgage",
  type: "Mortgage",
  balance: 200_000,
  interestRate: 4.5,
  termMonths: 300,
  ...over,
});

describe("selectHousingCost: renting", () => {
  it("uses the saved monthly rent and its share of take-home, to one decimal place", () => {
    const fig = run(facts({ housingStatus: "renting", monthlyHousingCost: 900 }), takeHome(2700));
    expect(fig).toEqual({
      status: "known",
      provenance: "user",
      value: {
        kind: "rent",
        monthly: 900,
        takeHomeMonthly: 2700,
        sharePct: 33.3,
        paymentEstimated: false,
      },
    });
  });

  it("is unknown without a saved rent, never a share of 0", () => {
    for (const cost of [null, 0, -50]) {
      const fig = run(
        facts({ housingStatus: "renting", monthlyHousingCost: cost }),
        takeHome(2700),
      );
      expect(fig).toEqual(figureUnknown(["monthlyHousingCost"], "not-set"));
    }
  });
});

describe("selectHousingCost: mortgage", () => {
  it("estimates a repayment payment from the stored balance, rate and term", () => {
    const fig = run(facts({ housingStatus: "mortgage" }), takeHome(3000), [mortgage()]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    const expected = calculateMonthlyMortgagePayment(200_000, 4.5, 300);
    expect(fig.value).toEqual({
      kind: "mortgage",
      monthly: expected,
      takeHomeMonthly: 3000,
      sharePct: Math.round((expected / 3000) * 1000) / 10,
      paymentEstimated: true,
    });
    expect(fig.provenance).toBe("assumption");
    expect(fig.assumptions).toEqual([MORTGAGE_ESTIMATE_NOTE]);
  });

  it("counts a joint mortgage's payment at the user's share (E34 C1)", () => {
    // Joint £200,000 mortgage at 40%: the snapshot counts a £80,000 balance, and the repayment
    // formula is linear in the balance, so the payment is 40% of the whole payment.
    const fig = run(facts({ housingStatus: "mortgage" }), takeHome(3000), [
      mortgage({ ownership: "joint", sharePercent: 40 }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    // Worked by hand: r = 0.045 / 12 = 0.00375, n = 300, (1.00375)^300 = 3.073742528.
    // Payment per pound borrowed = 0.00375 x 3.073742528 / 2.073742528 = 0.00555832478.
    // My share: 80,000 x 0.00555832478 = 444.6659824, which rounds to 444.67
    // (the whole loan, 200,000 x 0.00555832478 = 1,111.66; 40% of that is 444.66 before rounding).
    expect(fig.value.monthly).toBe(444.67);
  });

  it("sums every complete mortgage account and ignores other account types", () => {
    const accounts = [
      mortgage(),
      mortgage({ id: "m2", balance: 50_000, interestRate: 5, termMonths: 120 }),
      { id: "c", name: "Card", type: "Credit Card", balance: 400, interestRate: 20 },
    ];
    const fig = run(facts({ housingStatus: "mortgage" }), takeHome(4000), accounts);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    const expected =
      calculateMonthlyMortgagePayment(200_000, 4.5, 300) +
      calculateMonthlyMortgagePayment(50_000, 5, 120);
    expect(fig.value.monthly).toBeCloseTo(expected, 2);
  });

  it("falls back to the saved monthly cost when an account is incomplete", () => {
    const fig = run(
      facts({ housingStatus: "mortgage", monthlyHousingCost: 1100 }),
      takeHome(3000),
      [mortgage({ termMonths: null })],
    );
    expect(fig).toMatchObject({
      status: "known",
      provenance: "user",
      value: { kind: "mortgage", monthly: 1100, paymentEstimated: false },
    });
  });

  it("falls back to the saved monthly cost with no mortgage account at all", () => {
    const fig = run(facts({ housingStatus: "mortgage", monthlyHousingCost: 1000 }), takeHome(2500));
    expect(fig).toMatchObject({ status: "known", value: { monthly: 1000, sharePct: 40 } });
  });

  it("uses the saved monthly cost for an interest-only mortgage, never the repayment estimate", () => {
    const fig = run(facts({ housingStatus: "mortgage", monthlyHousingCost: 750 }), takeHome(3000), [
      mortgage({ repaymentType: "interest-only" }),
    ]);
    expect(fig).toMatchObject({
      status: "known",
      value: { monthly: 750, paymentEstimated: false },
    });
  });

  it("is unknown with incomplete details and no saved monthly cost", () => {
    const fig = run(facts({ housingStatus: "mortgage" }), takeHome(3000), [
      mortgage({ interestRate: null }),
    ]);
    expect(fig).toEqual(figureUnknown(["mortgageDetails"], "not-set"));
    const interestOnly = run(facts({ housingStatus: "mortgage" }), takeHome(3000), [
      mortgage({ repaymentType: "interest-only" }),
    ]);
    expect(interestOnly).toEqual(figureUnknown(["mortgageDetails"], "not-set"));
  });

  it("reads each account's own repayment type; an account with none set is estimated as repayment", () => {
    // The profile's old mortgage answer is no longer read (system audit leftovers, item 3), so a
    // profile that once said interest-only does not stop the estimate for an account with no type.
    const legacy = { ...facts({ housingStatus: "mortgage" }), mortgageType: "interest-only" };
    const fig = run(legacy, takeHome(3000), [mortgage({ repaymentType: null })]);
    // Worked by hand: 200,000 at 4.5% over 300 months is 200,000 x 0.00555832478 = 1,111.66
    // (the payment per pound borrowed is worked in the joint-share test above).
    expect(fig).toMatchObject({
      status: "known",
      value: { kind: "mortgage", monthly: 1111.66, paymentEstimated: true },
    });
  });

  it("estimates a repayment account and keeps an interest-only account's saved payment", () => {
    const fig = run(facts({ housingStatus: "mortgage" }), takeHome(4000), [
      mortgage({ repaymentType: "repayment" }),
      mortgage({ id: "m2", repaymentType: "interest-only", monthlyContribution: 250 }),
    ]);
    // Worked by hand: 1,111.66 estimated for m1 (as above) + 250 saved for m2 = 1,361.66.
    expect(fig).toMatchObject({
      status: "known",
      value: { monthly: 1361.66, paymentEstimated: true },
    });
  });
});

describe("selectHousingCost: living with family or friends", () => {
  it("uses the optional amount, and £0 when none is given", () => {
    const paying = run(
      facts({ housingStatus: "living_with_family", monthlyHousingCost: 300 }),
      takeHome(3000),
    );
    expect(isFigureKnown(paying) && paying.value).toMatchObject({
      kind: "household",
      monthly: 300,
      sharePct: 10,
      paymentEstimated: false,
    });
    for (const monthlyHousingCost of [null, 0]) {
      const fig = run(
        facts({ housingStatus: "living_with_family", monthlyHousingCost }),
        takeHome(3000),
      );
      expect(isFigureKnown(fig) && fig.value).toMatchObject({
        kind: "household",
        monthly: 0,
        sharePct: 0,
      });
    }
  });

  it("never reads as rent", () => {
    const fig = run(
      facts({ housingStatus: "living_with_family", monthlyHousingCost: 300 }),
      takeHome(3000),
    );
    expect(isFigureKnown(fig) && fig.value.kind).not.toBe("rent");
  });
});

describe("selectHousingCost: unknowns", () => {
  it("is unknown when housing status is not answered or the home is owned outright", () => {
    for (const housingStatus of [null, "own_outright"] as const) {
      const fig = run(facts({ housingStatus, monthlyHousingCost: 900 }), takeHome(2700));
      expect(fig).toEqual(figureUnknown(["housingStatus"], "not-set"));
    }
  });

  it("propagates take-home's missing facts", () => {
    const fig = run(
      facts({ housingStatus: "renting", monthlyHousingCost: 900 }),
      figureUnknown(["annualSalary", "pensionPercent"], "not-set"),
    );
    expect(fig).toEqual(figureUnknown(["annualSalary", "pensionPercent"], "not-set"));
  });

  it("names both housing and take-home facts when both are missing", () => {
    const fig = run(
      facts({ housingStatus: "renting" }),
      figureUnknown(["annualSalary"], "not-set"),
    );
    expect(fig).toEqual(figureUnknown(["monthlyHousingCost", "annualSalary"], "not-set"));
  });

  it("is unknown when take-home is not above zero", () => {
    const fig = run(facts({ housingStatus: "renting", monthlyHousingCost: 900 }), takeHome(0));
    expect(fig.status).toBe("unknown");
  });

  it("carries take-home's assumptions", () => {
    const th: Figure<TakeHome> = {
      ...(takeHome(2000) as Extract<Figure<TakeHome>, { status: "known" }>),
      provenance: "assumption",
      assumptions: ["Assuming no student loan."],
    };
    const fig = run(facts({ housingStatus: "renting", monthlyHousingCost: 500 }), th);
    expect(fig).toMatchObject({
      status: "known",
      provenance: "assumption",
      assumptions: ["Assuming no student loan."],
    });
  });
});

describe("fixedRateEnd", () => {
  const asOf = new Date("2026-11-14T12:00:00Z");

  it("counts whole calendar months remaining", () => {
    expect(fixedRateEnd("2027-05-14", asOf)).toEqual({
      date: "2027-05-14",
      monthsRemaining: 6,
      ended: false,
    });
    expect(fixedRateEnd("2027-05-13", asOf)?.monthsRemaining).toBe(5);
    expect(fixedRateEnd("2026-12-01", asOf)?.monthsRemaining).toBe(0);
  });

  it("is not ended on the day itself, and ended the day after", () => {
    expect(fixedRateEnd("2026-11-14", asOf)).toEqual({
      date: "2026-11-14",
      monthsRemaining: 0,
      ended: false,
    });
    expect(fixedRateEnd("2026-11-13", asOf)).toEqual({
      date: "2026-11-13",
      monthsRemaining: 0,
      ended: true,
    });
  });

  it("is null for a missing or malformed date", () => {
    for (const bad of [null, undefined, "", "14/11/2026", "2026-13-01", "2026-02-30", "soon"]) {
      expect(fixedRateEnd(bad, asOf)).toBeNull();
    }
  });
});

describe("selectFixedRateEnds", () => {
  it("lists mortgage accounts with a valid stored fix-end date only", () => {
    const asOf = new Date("2026-11-14T00:00:00Z");
    const accounts: Array<RawAccount> = [
      mortgage({ fixedRateEndDate: "2027-02-01" }),
      mortgage({ id: "m2", fixedRateEndDate: "not a date" }),
      mortgage({ id: "m3", fixedRateEndDate: null }),
      { id: "s", type: "Saving", balance: 10, fixedRateEndDate: "2027-01-01" },
    ];
    expect(selectFixedRateEnds(accounts, asOf)).toEqual([
      { accountId: "m1", date: "2027-02-01", monthsRemaining: 2, ended: false },
    ]);
  });
});

describe("selectHousingCost: a buy-to-let mortgage is not housing (system audit slice 4)", () => {
  // Residential: 186,000 at 4.5% over 300 months. Worked by hand: r = 0.045 / 12 = 0.00375,
  // (1.00375)^300 = 3.073742528, payment per pound = 0.00375 x 3.073742528 / 2.073742528
  // = 0.00555832478, so 186,000 x 0.00555832478 = 1,033.848 → £1,033.85.
  // Buy to let: 150,000 at 5% with no term saved (as migration 3 creates it from the profile).
  const residential = mortgage({ balance: 186_000, accountSubtype: "residential_mortgage" });
  const btl = mortgage({
    id: "b1",
    name: "Buy-to-let mortgage",
    accountSubtype: "btl_mortgage",
    balance: 150_000,
    interestRate: 5,
    termMonths: null,
  });

  it("estimates the home's payment only, and an incomplete buy-to-let one does not null it", () => {
    const fig = run(facts({ housingStatus: "mortgage" }), takeHome(3000), [residential, btl]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value.monthly).toBe(1033.85);
  });

  it("leaves a complete buy-to-let mortgage out of the sum too", () => {
    const fig = run(facts({ housingStatus: "mortgage" }), takeHome(3000), [
      residential,
      { ...btl, termMonths: 240 },
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value.monthly).toBe(1033.85);
  });
});

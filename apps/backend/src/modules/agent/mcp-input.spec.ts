import { McpInputResponse } from "@flump/api-contract";
import { DEFAULT_FINANCIAL_BASELINE } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import type { McpScope } from "@flump/mcp";
import { describe, expect, it } from "vite-plus/test";
import { toMcpInputToken, toMcpInputWire } from "./mcp-input";

const TOKEN_ID = "00000000-0000-4000-8000-000000000001";

/** Rows as the services return them: whole entities, decimals as strings, extra columns. */
const raw: BuildContextPackInput = {
  baseline: {
    ...DEFAULT_FINANCIAL_BASELINE,
    userId: "user_real",
    monthlyTakeHomeOverride: undefined,
  },
  netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
  accounts: [
    {
      id: "acc-1",
      userId: "user_real",
      name: "Monzo joint",
      type: "Current",
      balance: "1200.50",
      interestRate: "1.25",
      monthlyContribution: null,
      termMonths: null,
      fixedRateEndDate: null,
      currency: "GBP",
      isCurrent: true,
      bankConnectionId: "conn-secret",
      externalAccountId: "ext-secret",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
  ],
  accountDetails: [
    {
      id: 1,
      accountId: "acc-1",
      userId: "user_real",
      year: 2026,
      month: 5,
      value: "1100.00",
      source: "connected",
      importBatchId: "batch-secret",
    },
    // Mislabelled: this user's id on a row of an account that is not in the input.
    {
      id: 2,
      accountId: "acc-other",
      userId: "user_real",
      year: 2026,
      month: 5,
      value: 999,
      source: "manual",
    },
  ],
  budgetEntries: [
    {
      id: "b1",
      category: "Housing",
      name: "Rent to J Smith",
      amount: 900,
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
      notes: "private note",
    },
  ],
  taxRecords: [
    {
      id: "t1",
      type: "income",
      source: "rental",
      category: "rental_income",
      name: "Flat 2",
      amount: "800.00",
      frequency: "monthly",
      date: "2026-04-06",
      endDate: null,
      notes: "tenant name",
    },
  ],
};

const record = (id: string, category: string, name: string, amount: number, notes: string) => ({
  id,
  type: "income" as const,
  source: "rental" as const,
  category,
  name,
  amount,
  frequency: "one-off" as const,
  date: "2026-05-01",
  endDate: null,
  notes,
});

const entry = (id: string, category: string, name: string, amount: number, notes?: string) => ({
  id,
  category,
  name,
  amount,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  notes: notes ?? null,
});

describe("toMcpInputWire", () => {
  it("matches the contract for an anonymised and a full-read token", () => {
    for (const anonymise of [true, false]) {
      const body = {
        token: { id: TOKEN_ID, scopes: ["mcp:read:anonymized"], anonymizeInstitutions: anonymise },
        input: JSON.parse(JSON.stringify(toMcpInputWire(raw, anonymise))),
      };
      const parsed = McpInputResponse.safeParse(body);
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
  });

  it("sends only the named fields: no user id, connection id, batch id or foreign row", () => {
    const text = JSON.stringify(toMcpInputWire(raw, false));
    for (const hidden of ["conn-secret", "ext-secret", "batch-secret", "acc-other", "999"]) {
      expect(text, hidden).not.toContain(hidden);
    }
    const wire = toMcpInputWire(raw, false);
    expect(Object.keys(wire.accounts[0] ?? {}).sort()).toEqual([
      "balance",
      "currency",
      "fixedRateEndDate",
      "id",
      "interestRate",
      "isCurrent",
      "monthlyContribution",
      "name",
      "termMonths",
      "type",
    ]);
    expect(wire.accountDetails).toEqual([
      { accountId: "acc-1", year: 2026, month: 5, value: 1100, source: "connected" },
    ]);
  });

  it("turns decimals into numbers and keeps unknown rates null", () => {
    const wire = toMcpInputWire(raw, false);
    expect(wire.accounts[0]).toMatchObject({
      balance: 1200.5,
      interestRate: 1.25,
      monthlyContribution: null,
    });
    expect(wire.taxRecords[0]?.amount).toBe(800);
  });

  it("full read: typed names and categories lose characters a person cannot see", () => {
    const hidden = "\u{E0041}\u2060";
    const wire = toMcpInputWire(
      {
        ...raw,
        accounts: raw.accounts?.map((a) => ({ ...a, name: `Joint${hidden}` })),
        budgetEntries: raw.budgetEntries?.map((e) => ({
          ...e,
          name: `Gym${hidden}`,
          category: `Fun${hidden}`,
        })),
        taxRecords: raw.taxRecords?.map((t) => ({ ...t, name: `Fee${hidden}` })),
      },
      false,
    );
    expect(wire.accounts[0]?.name).toBe("Joint");
    expect(wire.budgetEntries[0]).toMatchObject({ name: "Gym", category: "Fun" });
    expect(wire.taxRecords[0]?.name).toBe("Fee");
  });

  it("anonymised: no name, note or user id; the figures and ids stay", () => {
    const wire = toMcpInputWire(raw, true);
    const text = JSON.stringify(wire);
    for (const hidden of [
      "Monzo",
      "J Smith",
      "private note",
      "Flat 2",
      "tenant name",
      "user_real",
    ]) {
      expect(text, hidden).not.toContain(hidden);
    }
    expect(wire.baseline.userId).toBe("anonymous-user");
    expect(wire.accounts[0]).toMatchObject({
      id: "acc-1",
      name: "Current Account #1",
      balance: 1200.5,
    });
    expect(wire.budgetEntries[0]).toMatchObject({ id: "b1", name: "Housing 1", amount: 900 });
    expect(wire.budgetEntries[0]).not.toHaveProperty("notes");
    expect(wire.taxRecords[0]).toMatchObject({
      id: "t1",
      name: "Rental 1",
      notes: null,
      amount: 800,
    });
  });

  describe("ruling 7: no typed budget or tax name reaches an anonymised token", () => {
    const SENTINELS = [
      "Barclays Joint 4471",
      "Mum's loan",
      "Marc Gallagher ISA",
      "Jane's nursery fund",
      "Housing 7",
      "Custom category 9",
      "Flat 2 Example Road",
      "tenant Q Zebedee",
    ];
    const sentinelRaw: BuildContextPackInput = {
      ...raw,
      accounts: [{ ...raw.accounts?.[0], name: "Barclays Joint 4471" }],
      budgetEntries: [
        entry("b1", "bills", "Barclays Joint 4471", 120, "Mum's loan"),
        entry("b2", "bills", "Housing 7", 80),
        entry("b3", "bills", "Barclays Joint 4471", 30),
        entry("b4", "Marc Gallagher ISA", "Mum's loan", 200, "Jane's nursery fund"),
        entry("b5", "Custom category 9", "Jane's nursery fund", 150),
      ],
      taxRecords: [
        record("t1", "rental_income", "Flat 2 Example Road", 900, "tenant Q Zebedee"),
        record("t2", "Custom category 9", "Mum's loan", 120, "Marc Gallagher ISA"),
      ],
    };

    it("replaces every typed name with a neutral label and keeps every amount", () => {
      const wire = toMcpInputWire(sentinelRaw, true);
      const text = JSON.stringify(wire);
      for (const sentinel of SENTINELS) {
        expect(text, sentinel).not.toContain(sentinel);
      }
      expect(wire.budgetEntries.map((e) => [e.name, e.category, e.amount])).toEqual([
        ["Bills 1", "bills", 120],
        ["Bills 2", "bills", 80],
        ["Bills 1", "bills", 30],
        ["Entry 1", "Custom category 1", 200],
        ["Entry 2", "Custom category 2", 150],
      ]);
      expect(wire.taxRecords.map((t) => [t.name, t.category, t.amount, t.notes])).toEqual([
        ["Rental 1", "rental_income", 900, null],
        ["Rental 2", "Custom category 1", 120, null],
      ]);
      const parsed = McpInputResponse.safeParse({
        token: { id: TOKEN_ID, scopes: ["mcp:read:anonymized"], anonymizeInstitutions: true },
        input: JSON.parse(text),
      });
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    });

    it("a token with personal details on gets the real names, and still no note", () => {
      const text = JSON.stringify(toMcpInputWire(sentinelRaw, false));
      for (const sentinel of SENTINELS.filter((s) => s !== "tenant Q Zebedee")) {
        expect(text, sentinel).toContain(sentinel);
      }
      // A tax record's note is never sent, whatever the settings (privacy policy).
      expect(text).not.toContain("tenant Q Zebedee");
    });
  });

  it("anonymised: a legacy free-text account type becomes a fixed word, never the stored text", () => {
    const legacy: BuildContextPackInput = {
      ...raw,
      accounts: [
        { ...raw.accounts?.[0], id: "acc-1", type: "Jane's ISA 4471" },
        { ...raw.accounts?.[0], id: "acc-2", type: " credit card " },
      ],
    };
    const wire = toMcpInputWire(legacy, true);
    const text = JSON.stringify(wire);
    for (const hidden of ["Jane", "4471"]) {
      expect(text, hidden).not.toContain(hidden);
    }
    expect(wire.accounts.map((a) => [a.name, a.type])).toEqual([
      ["Other Account #1", "Other"],
      ["Credit Card Account #1", "Credit Card"],
    ]);
    // A full-read token gets the stored type as it is.
    expect(toMcpInputWire(legacy, false).accounts[0]?.type).toBe("Jane's ISA 4471");
  });

  it("with personal details on keeps names, and sends no budget or tax note (H1)", () => {
    const wire = toMcpInputWire(raw, false);
    expect(wire.accounts[0]?.name).toBe("Monzo joint");
    expect(wire.baseline.userId).toBe("user_real");
    // Names may show; notes never do: no notes key on a budget entry, null on a tax record.
    expect(wire.budgetEntries.every((e) => !("notes" in e))).toBe(true);
    expect(wire.taxRecords.every((t) => t.notes === null)).toBe(true);
    expect(JSON.stringify(wire)).not.toContain("private note");
    expect(JSON.stringify(wire)).not.toContain("tenant name");
  });
});

const parse = (input: unknown) =>
  McpInputResponse.safeParse({
    token: { id: TOKEN_ID, scopes: ["mcp:read:anonymized"], anonymizeInstitutions: true },
    input: JSON.parse(JSON.stringify(input)),
  });

describe("toMcpInputWire: Breathing room choices", () => {
  const LODGER = { ...entry("b2", "income", "Lodger J Smith", 600), isIncome: true };
  const chosen = (excludedAccountIds: Array<string>, keptIncomeIds: Array<string>) => ({
    ...raw,
    budgetEntries: [...(raw.budgetEntries ?? []), LODGER],
    breathingRoomChoices: { excludedAccountIds, keptIncomeIds },
  });

  it("sends the accounts left out and the income kept, the linked take-home line included", () => {
    for (const anonymise of [true, false]) {
      const wire = toMcpInputWire(chosen(["acc-1"], ["b2", "linked:take-home"]), anonymise);
      expect(wire.breathingRoomChoices).toEqual({
        excludedAccountIds: ["acc-1"],
        keptIncomeIds: ["b2", "linked:take-home"],
      });
      const parsed = parse(wire);
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
  });

  it("sends either choice without the other", () => {
    expect(toMcpInputWire(chosen(["acc-1"], []), true).breathingRoomChoices).toEqual({
      excludedAccountIds: ["acc-1"],
      keptIncomeIds: [],
    });
    expect(toMcpInputWire(chosen([], ["b2"]), true).breathingRoomChoices).toEqual({
      excludedAccountIds: [],
      keptIncomeIds: ["b2"],
    });
  });

  it("never sends an id that names nothing in the input, or a spending line", () => {
    const wire = toMcpInputWire(chosen(["acc-other", "acc-1"], ["J Smith", "b1", "b2"]), false);
    expect(wire.breathingRoomChoices).toEqual({
      excludedAccountIds: ["acc-1"],
      keptIncomeIds: ["b2"],
    });
  });

  it("never sends an account left out that has since been closed", () => {
    const closed = { ...raw.accounts?.[0], id: "acc-closed", closedOn: "2026-05-01" };
    const wire = toMcpInputWire(
      { ...chosen(["acc-closed", "acc-1"], []), closedAccounts: [closed] },
      true,
    );
    expect(wire.closedAccounts?.map((a) => a.id)).toEqual(["acc-closed"]);
    expect(wire.breathingRoomChoices?.excludedAccountIds).toEqual(["acc-1"]);
  });

  it("sends no key when nothing is chosen, or nothing chosen is left", () => {
    expect(toMcpInputWire(raw, true)).not.toHaveProperty("breathingRoomChoices");
    expect(toMcpInputWire(chosen([], []), true)).not.toHaveProperty("breathingRoomChoices");
    expect(toMcpInputWire(chosen(["acc-other"], ["b1"]), true)).not.toHaveProperty(
      "breathingRoomChoices",
    );
  });
});

describe("toMcpInputWire: budget lines with dates", () => {
  it("sends a line's months and later amounts, and no key for a line with none", () => {
    const dated = {
      id: "b2",
      category: "bills",
      name: "Nursery",
      amount: 600,
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
      startMonth: "2027-01",
      endMonth: "2028-08",
      amountChanges: [{ month: "2027-09", amount: 500 }],
    };
    const wire = toMcpInputWire(
      { ...raw, budgetEntries: [...(raw.budgetEntries ?? []), dated] },
      true,
    );
    expect(wire.budgetEntries[0]).not.toHaveProperty("startMonth");
    expect(wire.budgetEntries[0]).not.toHaveProperty("amountChanges");
    expect(wire.budgetEntries[1]).toMatchObject({
      startMonth: "2027-01",
      endMonth: "2028-08",
      amountChanges: [{ month: "2027-09", amount: 500 }],
    });
    expect(parse(wire).success).toBe(true);
  });
});

describe("toMcpInputWire: joint shares and the saved retirement plan", () => {
  const ENTRY_ID = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c12";
  const JOINT_ID = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c13";
  const plan = {
    retirementAge: 60,
    planToAge: 85,
    target: {
      kind: "budget" as const,
      lineSettings: [{ budgetEntryId: ENTRY_ID, status: "continues" as const }],
    },
    housingOverride: { kind: "rent-for-life" as const, monthlyRentGbp: 900 },
    statePensionAge: 67,
    statePensionAnnualForecastGbp: 11_973,
    statePensionQualifyingYears: 30,
    growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
    inflationRate: 0.02,
    cashSavingsNominalRate: null,
    realRentGrowthRate: 0,
    excludedAccountIds: [JOINT_ID],
    spendingSteps: [{ fromAge: 75, yearlyAmount: 20_000 }],
    finalSalaryPensions: [
      { fromAge: 65, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: false },
    ],
  };
  const saved: BuildContextPackInput = {
    ...raw,
    accounts: [
      ...(raw.accounts ?? []),
      {
        id: JOINT_ID,
        name: "Joint ISA",
        type: "ISA",
        balance: "10000.00",
        ownership: "joint",
        sharePercent: "50.00",
        currency: "GBP",
        isCurrent: true,
      },
    ],
    retirementPlan: plan,
    birthYear: 1980,
  };

  it("sends a joint account's ownership and share, and the saved plan and birth year", () => {
    for (const anonymise of [true, false]) {
      const wire = toMcpInputWire(saved, anonymise);
      expect(wire.accounts[1]).toMatchObject({
        id: JOINT_ID,
        balance: 10_000,
        ownership: "joint",
        sharePercent: 50,
      });
      expect(wire.retirementPlan).toEqual(plan);
      expect(wire.birthYear).toBe(1980);
      const parsed = parse(wire);
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
  });

  it("sends the saved workplace pension so the local tools count it too, or null without a salary", () => {
    const workplacePension = {
      annualSalary: 40_000,
      employeePercent: 5,
      employerPercent: 3,
      isSalarySacrifice: true,
      passEmployerNi: false,
      notSet: ["pensionEmployerPercent" as const],
    };
    for (const anonymise of [true, false]) {
      const wire = toMcpInputWire({ ...saved, workplacePension }, anonymise);
      expect(wire.workplacePension).toEqual(workplacePension);
      const parsed = parse(wire);
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
    const none = toMcpInputWire({ ...saved, workplacePension: null }, false);
    expect(none.workplacePension).toBeNull();
    expect(parse(none).success).toBe(true);
    expect(toMcpInputWire(raw, false)).not.toHaveProperty("workplacePension");
  });

  it("never sends the saved number of children, even when it rides along on the row", () => {
    for (const anonymise of [true, false]) {
      const row = { ...saved, childBenefitChildren: 7, profile: { childBenefitChildren: 7 } };
      expect(JSON.stringify(toMcpInputWire(row, anonymise))).not.toMatch(/childBenefit/i);
    }
  });

  it("never sends the Breathing room target, even when it rides along on the row", () => {
    for (const anonymise of [true, false]) {
      const target = { breathingRoomTargetMonths: 7 };
      const row = { ...saved, ...target, profile: target };
      expect(JSON.stringify(toMcpInputWire(row, anonymise))).not.toMatch(/breathingRoomTarget/i);
    }
  });

  it("never sends the tax pot account or what it covers, even when it rides along on the row", () => {
    const taxPotAccountId = "6f1c2b52-3f0a-4d0e-9a53-0f2f6f0c7a11";
    for (const anonymise of [true, false]) {
      const pot = { taxPotAccountId, taxPotPaymentsOnAccount: true };
      const row = { ...saved, ...pot, profile: pot };
      const sent = JSON.stringify(toMcpInputWire(row, anonymise));
      expect(sent).not.toMatch(/taxPot/i);
      expect(sent).not.toContain(taxPotAccountId);
    }
  });

  it("leaves them out, or sends a null plan, when nothing is saved", () => {
    const wire = toMcpInputWire({ ...raw, retirementPlan: null, birthYear: null }, false);
    expect(wire.accounts[0]).not.toHaveProperty("ownership");
    expect(wire.accounts[0]).not.toHaveProperty("sharePercent");
    expect(wire.retirementPlan).toBeNull();
    expect(wire).not.toHaveProperty("birthYear");
    const bare = toMcpInputWire(raw, false);
    expect(bare).not.toHaveProperty("retirementPlan");
    expect(bare).not.toHaveProperty("birthYear");
    for (const input of [wire, bare]) {
      const parsed = parse(input);
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
  });

  it("a sole account with no share sends ownership and a null share", () => {
    const wire = toMcpInputWire(
      { ...raw, accounts: [{ ...raw.accounts?.[0], ownership: "sole", sharePercent: null }] },
      true,
    );
    expect(wire.accounts[0]).toMatchObject({ ownership: "sole", sharePercent: null });
  });

  it("sends a saved 0% deal end date, a null one as null, and leaves it out when absent", () => {
    const card = { ...raw.accounts?.[0], type: "Credit Card" };
    const withDate = toMcpInputWire(
      { ...raw, accounts: [{ ...card, promoZeroPercentUntil: "2027-02-01" }] },
      true,
    );
    expect(withDate.accounts[0]?.promoZeroPercentUntil).toBe("2027-02-01");
    const parsed = McpInputResponse.safeParse({
      token: { id: TOKEN_ID, scopes: ["mcp:read:anonymized"], anonymizeInstitutions: true },
      input: JSON.parse(JSON.stringify(withDate)),
    });
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    const cleared = toMcpInputWire(
      { ...raw, accounts: [{ ...card, promoZeroPercentUntil: null }] },
      true,
    );
    expect(cleared.accounts[0]?.promoZeroPercentUntil).toBeNull();
    expect(toMcpInputWire(raw, true).accounts[0]).not.toHaveProperty("promoZeroPercentUntil");
  });

  it("sends a mortgage's saved repayment type and leaves out one not set or unknown", () => {
    const home = { ...raw.accounts?.[0], type: "Mortgage" };
    const wire = (repaymentType: string | null | undefined) =>
      toMcpInputWire({ ...raw, accounts: [{ ...home, repaymentType } as never] }, true).accounts[0];
    expect(wire("interest-only")?.repaymentType).toBe("interest-only");
    expect(wire("repayment")?.repaymentType).toBe("repayment");
    for (const unset of [null, undefined, "Interest only"]) {
      expect(wire(unset)).not.toHaveProperty("repaymentType");
    }
    const parsed = McpInputResponse.safeParse({
      token: { id: TOKEN_ID, scopes: ["mcp:read:anonymized"], anonymizeInstitutions: true },
      input: JSON.parse(
        JSON.stringify(
          toMcpInputWire({ ...raw, accounts: [{ ...home, repaymentType: "interest-only" }] }, true),
        ),
      ),
    });
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });
});

const token = (scopes: Array<McpScope>, anonymise: boolean) =>
  toMcpInputToken(
    {
      userId: "user_real",
      tokenId: TOKEN_ID,
      scopes,
      anonymizeInstitutions: false,
      type: "pat",
    },
    anonymise,
  );

describe("toMcpInputToken", () => {
  it("describes the token and never names its owner", () => {
    const token = toMcpInputToken(
      {
        userId: "user_real",
        tokenId: TOKEN_ID,
        scopes: ["mcp:read:anonymized"],
        anonymizeInstitutions: true,
        type: "pat",
      },
      true,
    );
    expect(token).toEqual({
      id: TOKEN_ID,
      scopes: ["mcp:read:anonymized"],
      anonymizeInstitutions: true,
    });
    expect(JSON.stringify(token)).not.toContain("user_real");
  });

  it("reports the user's setting, never the token's stored flag or scopes", () => {
    // The token row says names may show and holds the retired full-read scope: neither counts.
    expect(token(["mcp:read:full"], true).anonymizeInstitutions).toBe(true);
    expect(token(["mcp:read:anonymized"], false).anonymizeInstitutions).toBe(false);
  });
});

describe("toMcpInputWire with stored values outside today's lists", () => {
  it("still matches the contract: a bad figure is left out and an old tax row is read as the tools read it", () => {
    const odd = {
      ...raw,
      baseline: {
        ...raw.baseline,
        age: Number.NaN,
        monthlyHousingCost: Number.NaN,
        annualGrossSalary: Number.NaN,
      },
      taxRecords: [
        { ...raw.taxRecords?.[0], type: "refund", frequency: "weekly" },
      ] as unknown as BuildContextPackInput["taxRecords"],
    };
    const wire = JSON.parse(JSON.stringify(toMcpInputWire(odd, true)));
    const parsed = McpInputResponse.shape.input.safeParse(wire);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    expect(wire.baseline).not.toHaveProperty("age");
    expect(wire.baseline).not.toHaveProperty("monthlyHousingCost");
    expect(wire.baseline.annualGrossSalary).toBe(0);
    expect(wire.taxRecords[0]).toMatchObject({ type: "expense", frequency: "one-off" });
  });
});

describe("toMcpInputWire carries the unsaved-figure list (PR 785 review, item 6)", () => {
  it("sends notSet so the local pack leaves unsaved pension rates out, never 0", () => {
    const unsaved: BuildContextPackInput = {
      ...raw,
      baseline: {
        ...raw.baseline,
        pensionContributionPct: 0,
        employerPensionMatchPct: 0,
        notSet: ["pensionContributionPct", "employerPensionMatchPct"],
      },
    };
    const wire = JSON.parse(JSON.stringify(toMcpInputWire(unsaved, false)));
    const parsed = McpInputResponse.shape.input.safeParse(wire);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    expect(wire.baseline.notSet).toEqual(["pensionContributionPct", "employerPensionMatchPct"]);
  });

  it("sends no notSet key when every figure is saved", () => {
    const wire = JSON.parse(JSON.stringify(toMcpInputWire(raw, false)));
    expect(wire.baseline).not.toHaveProperty("notSet");
  });

  it("sends the typed take-home in the profile facts, or null when none is saved (slice 6)", () => {
    const facts = {
      annualSalary: null,
      employmentType: "employed" as const,
      taxRegion: null,
      studentLoanPlans: null,
      pensionPercent: null,
      isSalarySacrifice: null,
      monthlyTakeHome: 2450,
      housingStatus: null,
      monthlyHousingCost: null,
      mortgageType: null,
      propertyOwnershipShare: null,
    };
    for (const anonymise of [true, false]) {
      const wire = toMcpInputWire({ ...raw, profileFacts: facts }, anonymise);
      expect(wire.profileFacts.monthlyTakeHome).toBe(2450);
      expect(McpInputResponse.shape.input.safeParse(wire).success).toBe(true);
    }
    expect(toMcpInputWire(raw, false).profileFacts.monthlyTakeHome).toBeNull();
  });

  it("leaves notSet off the workplace pension when both rates are saved", () => {
    const workplacePension = {
      annualSalary: 30_000,
      employeePercent: 5,
      employerPercent: 3,
      notSet: [],
    };
    const wire = toMcpInputWire({ ...raw, workplacePension }, false);
    expect(wire.workplacePension).not.toHaveProperty("notSet");
  });
});

describe("toMcpInputWire: the country's rules", () => {
  const facts = {
    annualSalary: null,
    employmentType: null,
    taxRegion: null,
    studentLoanPlans: null,
    pensionPercent: null,
    isSalarySacrifice: null,
    monthlyTakeHome: 2500,
    housingStatus: null,
    monthlyHousingCost: null,
    mortgageType: null,
    propertyOwnershipShare: null,
  };

  it("says a person outside the UK does not use UK rules, and nothing for the UK", () => {
    const abroad = toMcpInputWire({ ...raw, profileFacts: { ...facts, ukRules: false } }, false);
    expect(McpInputResponse.shape.input.parse(abroad).profileFacts.ukRules).toBe(false);
    const uk = toMcpInputWire({ ...raw, profileFacts: facts }, false);
    expect(McpInputResponse.shape.input.parse(uk).profileFacts).not.toHaveProperty("ukRules");
  });

  it("sends none of the saved UK answers, records or plan of a person outside the UK", () => {
    const saved = {
      ...raw,
      baseline: {
        ...raw.baseline,
        annualGrossSalary: 60_000,
        ukRegion: "SCOTLAND" as const,
        studentLoanPlan: "PLAN_2" as const,
        pensionContributionPct: 7,
      },
      workplacePension: { annualSalary: 60_000, employeePercent: 7, employerPercent: 3 },
      retirementPlan: raw.retirementPlan ?? { statePensionAge: 67 },
      profileFacts: {
        ...facts,
        annualSalary: 60_000,
        taxRegion: "SCOTLAND" as const,
        studentLoanPlans: ["PLAN_2" as const],
        pensionPercent: 7,
        isSalarySacrifice: true,
      },
    };
    const uk = toMcpInputWire(saved, false);
    expect(uk.baseline.annualGrossSalary).toBe(60_000);
    expect(uk.workplacePension).not.toBeNull();

    const abroad = McpInputResponse.shape.input.parse(
      toMcpInputWire(
        { ...saved, profileFacts: { ...saved.profileFacts, ukRules: false as const } },
        false,
      ),
    );
    expect(abroad.taxRecords).toEqual([]);
    expect(abroad.retirementPlan).toBeNull();
    expect(abroad.workplacePension).toBeNull();
    expect(abroad.baseline.notSet).toContain("annualGrossSalary");
    // The take-home pay they typed stays.
    expect(abroad.profileFacts.monthlyTakeHome).toBe(2500);
    expect(JSON.stringify(abroad)).not.toMatch(/60000|SCOTLAND|PLAN_2/);
  });
});

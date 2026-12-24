import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";
import { ACCOUNT_EXPORT_SECTIONS, AccountExportDocument } from "./account-export.js";
import type { AccountExportKey } from "./account-export.js";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const AT = "2026-12-20T09:30:00.000Z";
const LATER = "2026-12-21T10:45:00.000Z";
const stamps = { createdAt: AT, updatedAt: LATER };

const ROWS = {
  profile: {
    id: id(1),
    displayName: "Sam Example",
    firstName: "Sam",
    lastName: "Example",
    avatarUrl: null,
    currency: "GBP",
    country: "GB",
    employmentType: "employed",
    annualSalary: 31_200,
    payFrequency: "weekly",
    payBasis: "hourly",
    hourlyRate: 16,
    usualHoursAWeek: 37.5,
    loggedHoursAWeek: 36.25,
    payDayAmount: null,
    monthlyTakeHome: 2150.4,
    hasSecondIncome: true,
    secondIncomeMonthly: 120,
    hasRentalIncome: false,
    rentalIncomeMonthly: null,
    hasMortgage: true,
    mortgageType: "repayment",
    propertyOwnershipShare: 50,
    pensionPercent: 5,
    pensionEmployerPercent: 3,
    isSalarySacrifice: false,
    isSalarySacrificeEmployerNi: false,
    setupChecklistCompletedSteps: ["profile"],
    setupChecklistDismissed: true,
    customBudgetCategories: ["Allotment"],
    enabledPages: ["accounts", "budget"],
    dashboardWidgets: ["debt"],
    dashboardWidgetOrder: ["debt", "budget"],
    hasResetFinancialData: false,
    onboardingCompleted: true,
    taxRegion: "SCOTLAND",
    birthYear: 1988,
    checkInDay: 28,
    childBenefitChildren: 2,
    phoneTabs: ["budget"],
    quickActions: ["addDebt"],
    introsSeen: ["tour"],
    yourYearHidden: ["own"],
    yearStartMonth: 4,
    studentLoanPlans: ["PLAN_4"],
    housingStatus: "mortgage",
    monthlyHousingCost: 845.2,
    monthlyOtherOutgoings: 310,
    lastActiveAt: AT,
    netWorthCountsProperty: true,
    netWorthCountsStudentLoan: false,
    netWorthCountsPension: false,
    breathingRoomExcludedAccountIds: ["acc-1"],
    breathingRoomKeptIncomeIds: ["line-1"],
    breathingRoomTargetMonths: 6,
    taxPotAccountId: "acc-2",
    partnerMode: true,
    ...stamps,
  },
  retirementPlan: {
    id: id(2),
    retirementAge: 67,
    planToAge: 92,
    target: { kind: "typed", yearlyAmount: 24_000 },
    housingOverride: { kind: "own-outright" },
    statePensionAge: 68,
    statePensionAnnualForecastGbp: 11_502.4,
    statePensionQualifyingYears: 21,
    growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
    inflationRate: 0.025,
    cashSavingsNominalRate: null,
    realRentGrowthRate: 0.01,
    excludedAccountIds: [id(3)],
    spendingSteps: [
      { fromAge: 75, yearlyAmount: 24_000 },
      { fromAge: 85, yearlyAmount: 18_000 },
    ],
    finalSalaryPensions: [
      { fromAge: 65, yearlyAmount: 9400, risesWithPrices: true, paidFromSalary: false },
    ],
    ...stamps,
  },
  accounts: {
    id: id(3),
    name: "Home loan",
    type: "Mortgage",
    balance: -182_400.55,
    interestRate: 4.19,
    monthlyContribution: 845.2,
    termMonths: 288,
    fixedRateEndDate: "2028-03-31",
    isCurrent: false,
    currency: "GBP",
    studentLoanPlan: null,
    ownership: "joint",
    sharePercent: 50,
    accountSubtype: "residential_mortgage",
    creditLimit: null,
    promoZeroPercentUntil: null,
    connectionId: null,
    externalAccountId: null,
    linkedAccountId: id(4),
    repaymentType: "repayment",
    ratePeriods: [{ startDate: "2024-04-01", endDate: "2026-03-31", ratePct: 5.2 }],
    childMoney: false,
    closedOn: null,
    ...stamps,
  },
  accountDetails: {
    id: 71,
    accountId: id(3),
    year: 2026,
    month: 11,
    value: -183_100,
    asOfDate: "2026-11-30",
    source: "manual",
    importBatchId: null,
    updatedAt: LATER,
  },
  accountGoals: {
    id: id(5),
    accountId: id(3),
    targetAmount: 5000,
    targetDate: "2027-06-01",
    label: "Rainy day",
    ...stamps,
  },
  transactions: {
    id: id(6),
    accountId: id(3),
    amount: -42.1,
    description: "Groceries",
    category: "Food",
    timestamp: AT,
  },
  bankConnections: {
    id: id(7),
    institutionId: "example-bank",
    institutionName: "Example Bank",
    status: "connected",
    authType: "oauth",
    expiresAt: LATER,
    lastSyncedAt: AT,
    ...stamps,
  },
  bankOAuthStates: {
    id: id(8),
    institutionId: "example-bank",
    expiresAt: LATER,
    createdAt: AT,
  },
  budgetEntries: {
    id: id(9),
    category: "Housing",
    name: "Rent",
    amount: 900,
    frequency: "monthly",
    isIncome: false,
    isPrimaryIncome: false,
    isEssential: true,
    notes: null,
    isDefault: false,
    ownership: "joint",
    sharePercent: 40,
    linkKind: null,
    linkAccountId: null,
    startMonth: "2026-01",
    endMonth: null,
    amountChanges: [{ month: "2026-07", amount: 950 }],
    dueMonths: [],
    oneOff: false,
    ...stamps,
  },
  taxRecords: {
    id: id(10),
    type: "expense",
    source: "self-employed",
    category: "Travel",
    name: "Train to a client",
    amount: 38.6,
    frequency: "one-off",
    date: "2026-10-02",
    endDate: null,
    notes: "Return",
    receiptFilename: "ticket.png",
    receiptMimeType: "image/png",
    receiptData: "data:image/png;base64,AAAA",
    receiptDriveFileId: null,
    accountId: null,
    ...stamps,
  },
  snapshotCheckins: { month: "2026-11", completedAt: AT },
  importBatches: {
    id: id(11),
    status: "staged",
    payload: { rows: 3 },
    counts: { accounts: 1 },
    validationErrors: {},
    revertData: null,
    committedAt: null,
    revertedAt: null,
    expiresAt: LATER,
    ...stamps,
  },
  mcpTokens: {
    id: id(12),
    name: "Laptop",
    tokenPrefix: "flp_abcd",
    scopes: ["mcp:read"],
    anonymizeInstitutions: true,
    expiresAt: LATER,
    lastUsedAt: null,
    totalToolCalls: 4,
    revokedAt: null,
    createdAt: AT,
  },
  agentAuditEvents: {
    id: id(13),
    tokenId: id(12),
    connectionId: null,
    clientName: "An AI app",
    toolName: "list_accounts",
    scopesUsed: ["mcp:read"],
    outcome: "ok",
    errorCode: null,
    latencyMs: 41,
    responseBytes: 2048,
    createdAt: AT,
  },
  idempotencyKeys: { id: id(14), routeId: "accounts.create", statusCode: 201, createdAt: AT },
  auditEvents: {
    id: id(15),
    action: "user.exported",
    actorType: "user",
    targetId: null,
    requestId: "req-1",
    metadata: { sections: 40 },
    createdAt: AT,
  },
  consents: {
    id: id(16),
    kind: "ai_access",
    version: "2",
    targetId: id(12),
    grantedAt: AT,
    withdrawnAt: LATER,
  },
  termsAcceptances: {
    termsVersionAgreed: "0.3",
    privacyNoticeVersionShown: "0.4",
    acceptedAt: AT,
  },
  invoicingSettings: {
    id: id(17),
    defaultHourlyRate: 45,
    businessName: "Sam Example Design",
    businessAddress: "1 Example Street",
    businessEmail: "sam@example.com",
    vatNumber: null,
    invoicePrefix: "INV-",
    nextInvoiceSequence: 8,
    defaultPaymentTermsDays: 30,
    ...stamps,
  },
  workLogEntries: {
    id: id(18),
    date: "2026-12-01",
    description: "Drawings",
    hoursWorked: 3.5,
    hourlyRate: 45,
    amount: 157.5,
    clientName: "A client",
    incomeSource: "self-employed",
    invoiceId: id(19),
    notes: null,
    ...stamps,
  },
  invoices: {
    id: id(19),
    invoiceNumber: "INV-7",
    status: "issued",
    clientName: "A client",
    clientEmail: "client@example.com",
    clientAddress: null,
    issueDate: "2026-12-02",
    dueDate: "2027-01-01",
    paidDate: null,
    subtotal: 157.5,
    vatRatePct: 20,
    vatAmount: 31.5,
    total: 189,
    notes: null,
    taxRecordId: null,
    voidedEntryIds: [],
    voidedLines: null,
    ...stamps,
  },
  feedbackReports: {
    id: id(20),
    kind: "idea",
    message: "A darker chart.",
    source: "app.budget",
    appVersion: "1.4.0",
    platform: "web",
    status: "new",
    githubIssueUrl: null,
    trelloCardUrl: null,
    ...stamps,
  },
  billingCustomer: { stripeCustomerId: "customer-1", createdAt: AT },
  entitlementGrants: {
    id: id(21),
    source: "stripe",
    plan: "annual",
    providerRef: "ref-1",
    status: "active",
    currentPeriodEnd: LATER,
    endedReason: null,
    people: 2,
    purchasedAt: null,
    refundDecidedAt: null,
    attributedAt: null,
    ...stamps,
  },
  payHours: {
    id: id(22),
    periodStart: "2026-12-07",
    periodEnd: "2026-12-13",
    hours: 38.25,
    ...stamps,
  },
  payHistory: {
    id: id(52),
    startMonth: "2026-10-01",
    kind: "salary",
    amount: 31_200,
    ...stamps,
  },
  askAnswers: {
    id: id(23),
    questionId: "budget-improve",
    figuresHash: "abc123",
    answer: {
      blocks: [
        { kind: "heading", pieces: [{ text: "Where it goes" }] },
        { kind: "paragraph", pieces: [{ text: "You spend " }, { slot: "going_out" }] },
        { kind: "list", items: [[{ text: "Look at " }, { slot: "line_1_monthly" }]] },
      ],
    },
    createdAt: AT,
  },
  askUsage: {
    id: id(24),
    questionId: "budget-keep-to",
    month: "2026-12",
    inputTokens: 900,
    outputTokens: 210,
    cacheReadTokens: 400,
    costMicroUsd: 5300,
    outcome: "shown",
    reason: null,
    createdAt: AT,
  },
  legalNotices: {
    document: "terms",
    version: "0.3",
    claimedAt: AT,
    sentAt: null,
    skippedReason: "no_address",
  },
  checkInReminderConsent: {
    optedIn: false,
    consentedAt: AT,
    consentVersion: "check-in-reminders-1",
    optedOutAt: LATER,
    optOutSource: "email_link",
    updatedAt: LATER,
  },
  checkInReminderSends: { month: "2026-12", claimedAt: AT, sentAt: LATER, outcome: "sent" },
  aiDataAccess: {
    dataSets: ["budget"],
    showPersonalDetails: false,
    version: 3,
    ...stamps,
  },
  mcpOAuthConnections: {
    id: id(25),
    clientId: "client-1",
    clientName: "An AI app",
    scopes: ["mcp:read"],
    lastUsedAt: null,
    totalToolCalls: 2,
    approvedAt: AT,
    allowProposals: true,
    revokedAt: null,
    createdAt: AT,
  },
  workTimers: {
    id: id(26),
    startedAt: AT,
    description: "Drawings",
    clientName: null,
    hourlyRate: 45,
    workLogEntryId: id(18),
    ...stamps,
  },
  receiptReads: { id: id(27), outcome: "read", costMicroUsd: 1200, createdAt: AT },
  businesses: { id: id(28), name: "Example Ltd", ...stamps },
  businessCosts: {
    id: id(29),
    businessId: id(28),
    name: "Hosting",
    paidTo: "A host",
    amount: 15.38,
    originalAmount: 20,
    originalCurrency: "USD",
    rate: 1.3,
    frequency: "monthly",
    status: "active",
    dueDate: "2027-01-05",
    sharePercent: 80,
    notes: null,
    ...stamps,
  },
  newsEmails: {
    subscribed: true,
    consentedAt: AT,
    consentVersion: "news-1",
    source: "settings",
    unsubscribedAt: null,
    unsubscribeSource: null,
    updatedAt: LATER,
  },
  businessPayments: {
    id: id(30),
    businessId: id(28),
    costId: id(29),
    name: "Hosting",
    paidTo: "A host",
    amount: 15.38,
    originalAmount: 20,
    originalCurrency: "USD",
    rate: 1.3,
    paidOn: "2026-12-05",
    paidBy: "owner",
    sharePercent: 80,
    repaidOn: "2026-12-19",
    notes: null,
    receiptFilename: "receipt.pdf",
    receiptMimeType: "application/pdf",
    receiptData: "data:application/pdf;base64,AAAA",
    ...stamps,
  },
} satisfies {
  [Key in AccountExportKey]: z.infer<(typeof ACCOUNT_EXPORT_SECTIONS)[Key]>;
};

const NOT_A_MORTGAGE = {
  termMonths: null,
  fixedRateEndDate: null,
  ownership: "sole",
  sharePercent: null,
  accountSubtype: null,
  linkedAccountId: null,
  repaymentType: null,
  ratePeriods: null,
} satisfies Partial<z.infer<(typeof ACCOUNT_EXPORT_SECTIONS)["accounts"]>>;

const MORE_ROWS = {
  profile: [
    {
      ...ROWS.profile,
      avatarUrl: "https://pictures.example/sam.png",
      payFrequency: "monthly",
      payBasis: "salary",
      hourlyRate: null,
      usualHoursAWeek: null,
      loggedHoursAWeek: null,
      // A twelfth of the 31,200 salary.
      payDayAmount: 2600,
      hasRentalIncome: true,
      rentalIncomeMonthly: 650,
    },
  ],
  retirementPlan: [{ ...ROWS.retirementPlan, cashSavingsNominalRate: 0.03 }],
  accounts: [
    {
      ...ROWS.accounts,
      ...NOT_A_MORTGAGE,
      id: id(31),
      name: "Everyday card",
      type: "Credit Card",
      balance: -640.2,
      interestRate: 21.9,
      monthlyContribution: 80,
      creditLimit: 4500,
      promoZeroPercentUntil: "2027-09-30",
      connectionId: id(7),
      externalAccountId: "bank-account-9",
    },
    {
      ...ROWS.accounts,
      ...NOT_A_MORTGAGE,
      id: id(32),
      name: "Student loan",
      type: "Student Loan",
      balance: 0,
      interestRate: null,
      monthlyContribution: null,
      studentLoanPlan: "PLAN_2",
      closedOn: "2026-10-31",
    },
  ],
  accountDetails: [{ ...ROWS.accountDetails, id: 72, source: "agent", importBatchId: id(11) }],
  budgetEntries: [
    {
      ...ROWS.budgetEntries,
      id: id(36),
      name: "Car insurance",
      frequency: "annual",
      amountChanges: [],
      dueMonths: [3, 9],
    },
    {
      ...ROWS.budgetEntries,
      id: id(37),
      name: "New boiler",
      frequency: "annual",
      endMonth: "2027-03",
      amountChanges: [],
      oneOff: true,
    },
    {
      ...ROWS.budgetEntries,
      id: id(33),
      category: "Savings",
      name: "Rainy day",
      amount: 200,
      isEssential: false,
      notes: "Until the wedding",
      ownership: "sole",
      sharePercent: null,
      linkKind: "savings",
      linkAccountId: id(34),
      endMonth: "2026-12",
      amountChanges: [],
    },
  ],
  taxRecords: [
    {
      ...ROWS.taxRecords,
      id: id(35),
      source: "rental",
      category: "legal_management_fees",
      name: "Letting agent",
      frequency: "monthly",
      endDate: "2026-12-31",
      receiptData: null,
      receiptDriveFileId: "drive-file-1",
      accountId: id(3),
    },
  ],
  importBatches: [
    {
      ...ROWS.importBatches,
      id: id(36),
      status: "reverted",
      committedAt: AT,
      validationErrors: { "chunk-01": [{ ref: "row-2", code: "invalid_fields", field: "amount" }] },
      revertData: { rows: [], createdAccountIds: [], balances: [], skippedManual: [] },
      revertedAt: LATER,
    },
  ],
  mcpTokens: [{ ...ROWS.mcpTokens, id: id(37), lastUsedAt: AT, revokedAt: LATER }],
  agentAuditEvents: [
    {
      ...ROWS.agentAuditEvents,
      id: id(38),
      tokenId: null,
      connectionId: id(25),
      outcome: "error",
      errorCode: "INVALID_ARGUMENT",
    },
  ],
  auditEvents: [{ ...ROWS.auditEvents, id: id(39), action: "account.deleted", targetId: id(3) }],
  invoicingSettings: [{ ...ROWS.invoicingSettings, vatNumber: "GB000000000" }],
  workLogEntries: [{ ...ROWS.workLogEntries, id: id(40), notes: "Second draft" }],
  invoices: [
    {
      ...ROWS.invoices,
      id: id(41),
      invoiceNumber: "INV-6",
      status: "paid",
      clientAddress: "2 Example Street",
      paidDate: "2026-12-18",
      notes: "Thank you",
      taxRecordId: id(42),
    },
    {
      ...ROWS.invoices,
      id: id(43),
      invoiceNumber: "INV-5",
      status: "void",
      voidedEntryIds: [id(18)],
      voidedLines: [
        {
          date: "2026-12-01",
          description: "Drawings",
          hoursWorked: 3.5,
          hourlyRate: 45,
          amount: 157.5,
          notes: "First draft",
        },
      ],
    },
  ],
  feedbackReports: [
    {
      ...ROWS.feedbackReports,
      id: id(44),
      status: "accepted",
      githubIssueUrl: "https://github.com/example/flump/issues/1",
      trelloCardUrl: "https://trello.com/c/abcd1234",
    },
  ],
  entitlementGrants: [
    { ...ROWS.entitlementGrants, id: id(45), status: "ended", endedReason: "canceled" },
    {
      ...ROWS.entitlementGrants,
      id: id(51),
      source: "app_store",
      people: 1,
      purchasedAt: AT,
      refundDecidedAt: LATER,
      attributedAt: AT,
    },
  ],
  askUsage: [{ ...ROWS.askUsage, id: id(46), outcome: "refused", reason: "refusal" }],
  legalNotices: [{ ...ROWS.legalNotices, version: "0.4", sentAt: LATER, skippedReason: null }],
  mcpOAuthConnections: [
    { ...ROWS.mcpOAuthConnections, id: id(47), lastUsedAt: AT, revokedAt: LATER },
  ],
  workTimers: [{ ...ROWS.workTimers, id: id(48), clientName: "A client" }],
  businessCosts: [{ ...ROWS.businessCosts, id: id(49), notes: "Paid by card" }],
  newsEmails: [
    {
      ...ROWS.newsEmails,
      subscribed: false,
      unsubscribedAt: LATER,
      unsubscribeSource: "resend",
    },
  ],
  businessPayments: [{ ...ROWS.businessPayments, id: id(50), notes: "Paid by card" }],
} satisfies {
  [Key in AccountExportKey]?: ReadonlyArray<z.infer<(typeof ACCOUNT_EXPORT_SECTIONS)[Key]>>;
};

const firstRow = new Map<string, object>(Object.entries(ROWS));
const moreRows = new Map<string, ReadonlyArray<object>>(Object.entries(MORE_ROWS));

const isEmpty = (value: unknown) =>
  value === null || (typeof value === "object" && Object.keys(value).length === 0);

const SINGLE: ReadonlySet<string> = new Set([
  "profile",
  "retirementPlan",
  "billingCustomer",
  "checkInReminderConsent",
  "aiDataAccess",
  "newsEmails",
]);

const HEADER = { schemaVersion: 1, exportedAt: LATER, userId: "user_1" };
const FULL = {
  ...HEADER,
  ...Object.fromEntries(
    Object.entries(ROWS).map(([key, row]) => [key, SINGLE.has(key) ? row : [row]]),
  ),
};

describe("the account export", () => {
  it("carries every field of every table through unchanged (UK GDPR right of access)", () => {
    expect(AccountExportDocument.parse(FULL)).toEqual(FULL);
  });

  it.each(Object.entries(ACCOUNT_EXPORT_SECTIONS))(
    "%s carries each of its fields when there is something in it",
    (key, schema) => {
      const more = moreRows.get(key) ?? [];
      expect(more.map((row) => schema.parse(row))).toEqual(more);

      const seen = new Set(
        [firstRow.get(key) ?? {}, ...more].flatMap((row) =>
          Object.entries(row).flatMap(([field, value]) => (isEmpty(value) ? [] : [field])),
        ),
      );
      expect(Object.keys(schema.shape).filter((field) => !seen.has(field))).toEqual([]);
    },
  );

  it.each(Object.entries(ACCOUNT_EXPORT_SECTIONS))(
    "%s refuses a field it does not list, so nothing private slips into a file",
    (key, schema) => {
      const extra = schema.safeParse({ ...firstRow.get(key), unlistedSecret: "x" });
      expect(extra.error?.issues.map((issue) => issue.code)).toEqual(["unrecognized_keys"]);
      expect(schema.safeParse({}).success).toBe(false);
    },
  );

  it.each([
    ["invoices", "status", ["draft", "issued", "paid", "void"]],
    ["feedbackReports", "kind", ["bug", "problem", "idea"]],
    ["feedbackReports", "platform", ["web", "ios", "android"]],
    ["feedbackReports", "status", ["new", "accepted", "dismissed"]],
  ] as const)("%s takes every %s a row can be saved with", (key, field, values) => {
    const takes = (value: string) =>
      ACCOUNT_EXPORT_SECTIONS[key].safeParse({ ...ROWS[key], [field]: value }).success;
    expect(values.filter((value) => !takes(value))).toEqual([]);
    expect(takes("something else")).toBe(false);
  });
});

describe("an export written by an older backend", () => {
  it("reads the sections it never had as empty, or as no row", () => {
    const OLDEST = [
      "accounts",
      "accountDetails",
      "transactions",
      "bankConnections",
      "bankOAuthStates",
      "budgetEntries",
      "taxRecords",
      "snapshotCheckins",
      "importBatches",
      "mcpTokens",
      "agentAuditEvents",
      "idempotencyKeys",
      "auditEvents",
      "consents",
      "termsAcceptances",
      "invoicingSettings",
      "workLogEntries",
      "invoices",
    ];
    const old = {
      ...HEADER,
      profile: null,
      retirementPlan: null,
      ...Object.fromEntries(OLDEST.map((key) => [key, []])),
    };
    expect(AccountExportDocument.parse(old)).toEqual({
      ...old,
      feedbackReports: [],
      billingCustomer: null,
      entitlementGrants: [],
      payHours: [],
      payHistory: [],
      askAnswers: [],
      askUsage: [],
      legalNotices: [],
      checkInReminderConsent: null,
      checkInReminderSends: [],
      aiDataAccess: null,
      mcpOAuthConnections: [],
      workTimers: [],
      receiptReads: [],
      businesses: [],
      businessCosts: [],
      newsEmails: null,
      businessPayments: [],
    });
  });

  it("reads a profile from before the newer settings as those settings then behaved", () => {
    const {
      payFrequency: _payFrequency,
      payBasis: _payBasis,
      introsSeen: _introsSeen,
      netWorthCountsPension: _netWorthCountsPension,
      partnerMode: _partnerMode,
      breathingRoomTargetMonths: _breathingRoomTargetMonths,
      taxPotAccountId: _taxPotAccountId,
      ...older
    } = ROWS.profile;
    expect(ACCOUNT_EXPORT_SECTIONS.profile.parse(older)).toEqual({
      ...older,
      payFrequency: "monthly",
      payBasis: "salary",
      introsSeen: [],
      netWorthCountsPension: true,
      partnerMode: false,
      breathingRoomTargetMonths: null,
      taxPotAccountId: null,
    });
  });

  it("reads a retirement plan from before spending could change with age as having no changes", () => {
    const { spendingSteps: _spendingSteps, ...older } = ROWS.retirementPlan;
    expect(ACCOUNT_EXPORT_SECTIONS.retirementPlan.parse(older)).toEqual({
      ...older,
      spendingSteps: [],
    });
  });

  it("reads an AI connection from before approval as waiting, and not allowed to propose", () => {
    const {
      approvedAt: _approvedAt,
      allowProposals: _allowProposals,
      ...older
    } = ROWS.mcpOAuthConnections;
    expect(ACCOUNT_EXPORT_SECTIONS.mcpOAuthConnections.parse(older)).toEqual({
      ...older,
      approvedAt: null,
      allowProposals: false,
    });
  });
});

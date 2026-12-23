import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";
import {
  CreateDebtPayoffGoalChangeRequest,
  CreateMortgageWithPropertyRequest,
  DeleteHomePairRequest,
  SaveHomePairRequest,
  UpdateAccountRequest,
} from "./domains/accounts.js";
import { UpdateAiDataAccessRequest } from "./domains/ai-data-access.js";
import { CreateBudgetEntryRequest } from "./domains/budget.js";
import {
  RepayBusinessPaymentsRequest,
  SaveBusinessCostRequest,
  SaveBusinessPaymentRequest,
} from "./domains/business.js";
import { UpdateCheckInRemindersRequest } from "./domains/check-in-reminders.js";
import { AddFeatureReviewRequest } from "./domains/features.js";
import {
  FeedbackAppVersion,
  FeedbackMessage,
  FeedbackSource,
  GithubIssueUrl,
  TrelloCardUrl,
  UpdateFeedbackReportRequest,
} from "./domains/feedback.js";
import {
  HouseholdChildBenefitChargeResponse,
  HouseholdRetirementMember,
  HouseholdViewNetWorthMonth,
} from "./domains/household.js";
import {
  ImportRef,
  ImportRowKey,
  StageChangesRequest,
  StageImportRequest,
} from "./domains/imports.js";
import {
  AgentUpdateInvoicingSettingsRequest,
  HoursWorked,
  StartWorkTimerRequest,
} from "./domains/invoicing.js";
import { CreateMcpTokenRequest } from "./domains/mcp-tokens.js";
import { UpdateNewsEmailsRequest } from "./domains/news-emails.js";
import {
  AgentUpdateProfileFinanceRequest,
  CreatePayHoursRequest,
  UpdateChecklistRequest,
  UpdatePayHoursChangeRequest,
  UpdateProfileRequest,
} from "./domains/profile.js";
import {
  AgentUpdateRetirementPlanRequest,
  UpsertRetirementPlanRequest,
} from "./domains/retirement.js";
import { SnapshotMonth } from "./domains/snapshots.js";
import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  CreateSplitGroupRequest,
  UpdateSplitGroupRequest,
  UpdateSplitPersonRequest,
} from "./domains/split-costs.js";
import { CreateTaxRecordRequest, LEGACY_PAYE_SALARY_CATEGORY } from "./domains/tax.js";
import { IdempotencyKey, ResourceEtag } from "./http-headers.js";
import { PageCursor } from "./pagination.js";
import {
  Currency,
  IsoDateTime,
  Money,
  MoneyNonNegative,
  PensionPercent,
  Percent,
  PositiveMoney,
} from "./primitives.js";
import { parseAgainst } from "./validate.js";

const A = "3f0e0c5e-7a55-4c1b-9d8c-0a1b2c3d4e5f";
const B = "b8a7c6d5-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const DAY = "2026-12-20";
const ROOT = "(root)";

const hours = { periodStart: "2026-12-07", periodEnd: "2026-12-13", hours: 37.5 };
const cost = {
  name: "Hosting",
  paidTo: null,
  amount: 20,
  original: null,
  frequency: "monthly",
  status: "active",
  dueDate: null,
  sharePercent: null,
  notes: null,
};
const payment = {
  costId: null,
  name: "Hosting",
  paidTo: null,
  amount: 20,
  original: null,
  paidOn: DAY,
  paidBy: "business",
  sharePercent: null,
  repaidOn: null,
  notes: null,
};
const member = {
  addedBy: "you",
  retirementAge: 67,
  alreadyRetired: false,
  yearlyIncomeAfterTaxGbp: { lower: 14_000, middle: 17_000, higher: 21_000 },
  incomeUnavailable: null,
  includesStatePension: true,
  statePensionYearlyGbp: 11_502.4,
};
const broughtForward = {
  type: "expense",
  source: "rental",
  category: "finance_costs_brought_forward",
  name: "From last year",
  amount: 400,
  frequency: "annual",
  date: DAY,
};
const splitCost = {
  id: A,
  what: "Dinner",
  amount: 10,
  paidBy: A,
  date: DAY,
  method: "exact",
  people: [{ personId: A, amount: 10 }],
};
const change = { ref: "row-1", kind: "budget_entry", action: "add" };
const twice = [A, A];

/** What is wrong, the schema, a body with that one thing wrong, and the field to point at. */
const REFUSALS: ReadonlyArray<[string, z.ZodType, unknown, string]> = [
  // Accounts and the home form.
  [
    "a property worth £0",
    CreateMortgageWithPropertyRequest,
    { mortgage: { name: "Home loan", balance: 1000 }, property: { balance: 0 } },
    "property.balance",
  ],
  ["a home with neither side", SaveHomePairRequest, {}, ROOT],
  [
    "other mortgages on a property that is not saved",
    SaveHomePairRequest,
    { property: { fields: {} }, otherMortgages: [{ accountId: A, fields: {} }] },
    ROOT,
  ],
  ["deleting neither a home nor a mortgage", DeleteHomePairRequest, {}, ROOT],
  [
    "two mortgage rates on one day",
    UpdateAccountRequest,
    {
      ratePeriods: [
        { startDate: "2025-01-01", endDate: "2025-06-30", ratePct: 4 },
        { startDate: "2025-06-30", endDate: "2025-12-31", ratePct: 5 },
      ],
    },
    "ratePeriods",
  ],
  [
    "a paid-off-by day inside a month",
    CreateDebtPayoffGoalChangeRequest,
    { accountId: A, targetDate: "2027-03-02" },
    "targetDate",
  ],
  // The profile.
  ["a picture that is not https", UpdateProfileRequest, { avatarUrl: "http://a.b" }, "avatarUrl"],
  [
    "a Home section twice",
    UpdateProfileRequest,
    { dashboardWidgetOrder: ["debt", "debt"] },
    "dashboardWidgetOrder",
  ],
  [
    "a phone tab twice",
    UpdateProfileRequest,
    { phoneTabs: ["budget", "budget", "accounts"] },
    "phoneTabs",
  ],
  [
    "a quick action twice",
    UpdateProfileRequest,
    { quickActions: ["addDebt", "addDebt"] },
    "quickActions",
  ],
  [
    "a hidden part twice",
    UpdateProfileRequest,
    { yourYearHidden: ["own", "own"] },
    "yourYearHidden",
  ],
  ["an intro twice", UpdateProfileRequest, { introsSeen: ["tour", "tour"] }, "introsSeen"],
  ["a rate over the most", UpdateProfileRequest, { hourlyRate: 1_000_000.01 }, "hourlyRate"],
  ["a third of an hour", UpdateProfileRequest, { usualHoursAWeek: 37.333 }, "usualHoursAWeek"],
  ["too much a pay day", UpdateProfileRequest, { payDayAmount: 100_000_000.01 }, "payDayAmount"],
  [
    "an agent's share of nothing",
    AgentUpdateProfileFinanceRequest,
    { propertyOwnershipShare: 0.5 },
    "propertyOwnershipShare",
  ],
  [
    "a picture address over 2,048 characters",
    UpdateProfileRequest,
    { avatarUrl: `https://a.b/${"p".repeat(2037)}` },
    "avatarUrl",
  ],
  ["a checklist change that changes nothing", UpdateChecklistRequest, {}, ROOT],
  // The hours log.
  [
    "hours from before anyone's current pay",
    CreatePayHoursRequest,
    { ...hours, periodStart: "1999-12-31", periodEnd: "2000-01-01" },
    "periodStart",
  ],
  [
    "a stretch of 32 days",
    CreatePayHoursRequest,
    { ...hours, periodStart: "2026-10-01", periodEnd: "2026-11-01" },
    "periodEnd",
  ],
  [
    "a stretch that ends before it starts",
    CreatePayHoursRequest,
    { ...hours, periodEnd: "2026-12-06", hours: 0 },
    "periodEnd",
  ],
  // 7 days hold 168 hours.
  ["more hours than the days hold", CreatePayHoursRequest, { ...hours, hours: 168.25 }, "hours"],
  ["hours to three places", CreatePayHoursRequest, { ...hours, hours: 1.234 }, "hours"],
  [
    "an edit to before anyone's current pay",
    UpdatePayHoursChangeRequest,
    { periodStart: "1999-12-31" },
    "periodStart",
  ],
  ["edited hours to three places", UpdatePayHoursChangeRequest, { hours: 1.234 }, "hours"],
  ["an hours edit with no field", UpdatePayHoursChangeRequest, {}, ROOT],
  // Emails: turning them on needs the wording that was agreed to.
  [
    "reminders turned on without the wording",
    UpdateCheckInRemindersRequest,
    { optedIn: true },
    "consentVersion",
  ],
  [
    "news turned on without the wording",
    UpdateNewsEmailsRequest,
    { subscribed: true },
    "consentVersion",
  ],
  // The Business area.
  ["a cost with no amount", SaveBusinessCostRequest, { ...cost, amount: null }, "amount"],
  [
    "another currency beside no amount",
    SaveBusinessCostRequest,
    {
      ...cost,
      amount: null,
      frequency: "as-you-go",
      original: { amount: 20, currency: "USD", rate: null },
    },
    "original",
  ],
  [
    "paying the business back",
    SaveBusinessPaymentRequest,
    { ...payment, repaidOn: DAY },
    "repaidOn",
  ],
  [
    "one payment repaid twice",
    RepayBusinessPaymentsRequest,
    { paymentIds: twice, total: 40, repaidOn: DAY },
    "paymentIds",
  ],
  // Group expenses.
  [
    "a name over 60 characters",
    CreateSplitGroupRequest,
    { id: A, name: "n".repeat(61), me: { id: A, name: "Sam" }, people: [] },
    "name",
  ],
  [
    "a part of half a penny",
    AddSplitCostRequest,
    { ...splitCost, people: [{ personId: A, amount: 0.005 }] },
    "people.0.amount",
  ],
  ["a group edit with no field", UpdateSplitGroupRequest, {}, ROOT],
  ["a person edit with no field", UpdateSplitPersonRequest, {}, ROOT],
  [
    "a payment to oneself",
    AddSplitPaymentRequest,
    { id: B, from: A, to: A, amount: 10, date: DAY },
    ROOT,
  ],
  // Budget and tax.
  [
    "a budget line that ends before it starts",
    CreateBudgetEntryRequest,
    { category: "Housing", amount: 900, startMonth: "2026-05", endMonth: "2026-04" },
    ROOT,
  ],
  [
    "brought-forward costs on self-employment",
    CreateTaxRecordRequest,
    { ...broughtForward, source: "self-employed" },
    "source",
  ],
  [
    "brought-forward costs as income",
    CreateTaxRecordRequest,
    { ...broughtForward, type: "income" },
    "type",
  ],
  [
    "brought-forward costs every month",
    CreateTaxRecordRequest,
    { ...broughtForward, frequency: "monthly" },
    "frequency",
  ],
  [
    "a salary saved as a tax record",
    CreateTaxRecordRequest,
    { ...broughtForward, type: "income", source: "paye", category: LEGACY_PAYE_SALARY_CATEGORY },
    "category",
  ],
  [
    "a category from no list",
    CreateTaxRecordRequest,
    { ...broughtForward, category: "Moon dust" },
    "category",
  ],
  // The retirement plan.
  [
    "a plan that ends the year it starts",
    UpsertRetirementPlanRequest,
    { retirementAge: 67, planToAge: 67 },
    "planToAge",
  ],
  [
    "a budget line twice in a target",
    AgentUpdateRetirementPlanRequest,
    {
      target: {
        kind: "budget",
        lineSettings: twice.map((budgetEntryId) => ({ budgetEntryId, status: "stops" })),
      },
    },
    "target.lineSettings",
  ],
  [
    "an account left out twice",
    AgentUpdateRetirementPlanRequest,
    { excludedAccountIds: twice },
    "excludedAccountIds",
  ],
  // The household view.
  [
    "an age beside retired",
    HouseholdRetirementMember,
    { ...member, alreadyRetired: true },
    "retirementAge",
  ],
  [
    "an income beside a reason for none",
    HouseholdRetirementMember,
    { ...member, incomeUnavailable: "planEnded" },
    "incomeUnavailable",
  ],
  ["a month 13", HouseholdViewNetWorthMonth.pick({ month: true }), { month: "2026-13" }, "month"],
  [
    "a tax year with a dash",
    HouseholdChildBenefitChargeResponse,
    { higherIncome: "you", taxYear: "2026-27" },
    "taxYear",
  ],
  // Feedback, features and AI.
  ["a blank message", FeedbackMessage, "  ", ROOT],
  ["a message over 4,000", FeedbackMessage, "a".repeat(4001), ROOT],
  ["a control character", FeedbackMessage, `a${String.fromCharCode(27)}b`, ROOT],
  ["half a character", FeedbackMessage, `a${String.fromCharCode(0xd8_3d)}`, ROOT],
  ["a source with a slash", FeedbackSource, "app/budget", ROOT],
  ["a version with a space", FeedbackAppVersion, "1.0 beta", ROOT],
  ["a pull request for an issue", GithubIssueUrl, "https://github.com/a/b/pull/1", ROOT],
  ["a board for a card", TrelloCardUrl, "https://trello.com/b/AbCd1234", ROOT],
  ["a report edit with no field", UpdateFeedbackReportRequest, {}, ROOT],
  [
    "a review link that is not https",
    AddFeatureReviewRequest,
    { step: "copy", checkedBy: "Sam", checkedOn: DAY, link: "http://example.com" },
    "link",
  ],
  [
    "a data set twice",
    UpdateAiDataAccessRequest,
    { dataSets: ["budget", "budget"], showPersonalDetails: false, version: 0 },
    "dataSets",
  ],
  // Six months is not one of the choices: 7, 30, 90 or 365 days.
  [
    "a token for 180 days",
    CreateMcpTokenRequest,
    { name: "Laptop", expiryDays: 180 },
    "expiryDays",
  ],
  // Imports and work.
  [
    "a business name that hides a character",
    AgentUpdateInvoicingSettingsRequest,
    { businessName: `Sam${String.fromCharCode(0x20_0b)}Example` },
    "businessName",
  ],
  ["a sheet reference with a space", ImportRef, "row 1", ROOT],
  ["a row key with no month", ImportRowKey, "row-1:2026", ROOT],
  [
    "a short import key",
    StageImportRequest,
    { idempotencyKey: "short", accounts: [], balances: [] },
    "idempotencyKey",
  ],
  [
    "a short change key",
    StageChangesRequest,
    { idempotencyKey: "short", changes: [] },
    "idempotencyKey",
  ],
  [
    "a change kind in capitals",
    StageChangesRequest,
    { idempotencyKey: "change-set-1", changes: [{ ...change, kind: "Budget" }] },
    "changes.0.kind",
  ],
  ["work to three places", HoursWorked, 1.234, ROOT],
  [
    "a timer started twice over",
    StartWorkTimerRequest,
    {
      description: "Drawings",
      hourlyRate: 45,
      startedAt: `${DAY}T09:00:00Z`,
      startedMinutesAgo: 5,
    },
    ROOT,
  ],
  ["a timer with no rate", StartWorkTimerRequest, { description: "Drawings" }, ROOT],
  // Values every request shares.
  ["ten billion", Money, 1e10, ROOT],
  ["half a penny", Money, 0.005, ROOT],
  ["a negative contribution", MoneyNonNegative, -0.01, ROOT],
  ["a percentage to three places", Percent, 4.125, ROOT],
  ["a pension rate to five places", PensionPercent, 3.22061, ROOT],
  ["a payment of half a penny", PositiveMoney, 0.005, ROOT],
  ["a date-time that is not one", IsoDateTime, "tomorrow", ROOT],
  ["a currency in small letters", Currency, "gbp", ROOT],
  ["a month with no year", SnapshotMonth, "11", ROOT],
  ["an idempotency key with a line break", IdempotencyKey, "a\nb", ROOT],
  ["an ETag from elsewhere", ResourceEtag, '"abc"', ROOT],
  ["a made-up cursor", PageCursor, "page 2", ROOT],
];

describe("a refused request", () => {
  // The apps put the message beside the field, so a refusal has to name the field and say why in
  // Flump's own words. The wording itself is not pinned here, only that there is some.
  it.each(REFUSALS)("%s: names the field and gives a reason", (_what, schema, body, path) => {
    const result = parseAgainst(schema, body);
    const issues = result.ok ? [] : result.issues;
    expect(issues.map((issue) => issue.path)).toEqual([path]);
    expect(["custom", "invalid_format", "too_small", "too_big"]).toContain(issues[0]?.code);
    // zod's own defaults all start with one of these.
    expect(issues[0]?.message).not.toMatch(/^(?:$|Invalid|Too (?:big|small))/);
  });
});

import type { McpInputResponse } from "@flump/api-contract";
import {
  anonymiseContextPackInput,
  budgetRowLinkOf,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
  isLifetimeIsa,
  LINKED_TAKE_HOME_ID,
  visibleText,
} from "@flump/finance-engine";
import type {
  BuildContextPackInput,
  RawAccount,
  RetirementSavedPlanInput,
} from "@flump/finance-engine";
import type { VerifiedToken } from "@flump/mcp";

type WireInput = McpInputResponse["input"];
type WirePlan = NonNullable<WireInput["retirementPlan"]>;

const num = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : num(value);
/** An optional figure: left out when absent or not a finite number (JSON would send null). */
const optionalNum = (value: number | undefined): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;
const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);
/** JSON drops undefined; the strict contract schema does not, so optional keys are left out. */
const defined = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

/**
 * One account as the contract sends it. No connection, provider or external id. Typed text here and
 * below loses its hidden characters at the source, so an older local connector gets it clean too.
 */
const toWireAccount = (a: RawAccount): WireInput["accounts"][number] =>
  defined({
    id: String(a.id ?? ""),
    name: visibleText(String(a.name ?? "")),
    type: visibleText(String(a.type ?? "")),
    // Only when marked, so the input of everyone else is as older clients know it.
    childMoney: a.childMoney === true ? true : undefined,
    accountSubtype: isLifetimeIsa(a) ? "lifetime_isa" : undefined,
    heldBefore: a.heldBefore === true ? true : undefined,
    balance: num(a.balance),
    interestRate: numOrNull(a.interestRate),
    monthlyContribution: numOrNull(a.monthlyContribution),
    termMonths: numOrNull(a.termMonths),
    fixedRateEndDate: textOrNull(a.fixedRateEndDate),
    currency: String(a.currency ?? "GBP"),
    isCurrent: a.isCurrent !== false,
    // A joint account counts at the user's share, as the remote tools count it.
    ownership: ownershipOf(a.ownership),
    sharePercent: a.sharePercent === undefined ? undefined : numOrNull(a.sharePercent),
    // The 0% deal end, so the payoff tools switch rate on that date as the Debt page does.
    promoZeroPercentUntil:
      a.promoZeroPercentUntil === undefined ? undefined : textOrNull(a.promoZeroPercentUntil),
    // How a mortgage is repaid, so the housing figure never estimates an interest-only one
    // as repayment (system audit leftovers, item 3: the profile's answer is no longer read).
    repaymentType:
      a.repaymentType === "repayment" || a.repaymentType === "interest-only"
        ? a.repaymentType
        : undefined,
  });

/**
 * The input for a person where the UK rules do not apply: the answers only those rules read, the
 * tax records and the retirement plan are blanked as "not saved", so a local server of any
 * version has no UK figure to work out. The contract keeps every key. They stay saved.
 */
function withoutUkAnswers(input: BuildContextPackInput): BuildContextPackInput {
  const facts = input.profileFacts;
  if (facts?.ukRules !== false) {
    return input;
  }
  return {
    ...input,
    baseline: {
      ...input.baseline,
      ukRegion: "ENGLAND_NI_WALES",
      ukRegionAssumed: true,
      annualGrossSalary: 0,
      pensionContributionPct: 0,
      employerPensionMatchPct: 0,
      isSalarySacrifice: false,
      studentLoanPlan: "NONE",
      notSet: [
        "annualGrossSalary",
        "pensionContributionPct",
        "employerPensionMatchPct",
        "isSalarySacrifice",
      ],
    },
    profileFacts: {
      ...facts,
      annualSalary: null,
      taxRegion: null,
      studentLoanPlans: null,
      pensionPercent: null,
      isSalarySacrifice: null,
    },
    taxRecords: [],
    ...(input.retirementPlan !== undefined && { retirementPlan: null }),
    ...(input.workplacePension !== undefined && { workplacePension: null }),
  };
}

/**
 * The Breathing room choices, or null when nothing is chosen. An id leaves only when it names an
 * account or a budget income line of this same input, or the linked take-home line (which has a
 * fixed id and no row): the figure ignores any other id, and the profile takes any text as one.
 */
function toWireBreathingRoomChoices(
  input: BuildContextPackInput,
): NonNullable<WireInput["breathingRoomChoices"]> | null {
  const accountIds = new Set((input.accounts ?? []).map((a) => String(a.id ?? "")));
  const incomeIds = new Set([
    LINKED_TAKE_HOME_ID,
    ...(input.budgetEntries ?? []).filter((e) => e.isIncome).map((e) => e.id),
  ]);
  const choices = input.breathingRoomChoices;
  const excludedAccountIds = (choices?.excludedAccountIds ?? []).filter((id) => accountIds.has(id));
  const keptIncomeIds = (choices?.keptIncomeIds ?? []).filter((id) => incomeIds.has(id));
  return excludedAccountIds.length > 0 || keptIncomeIds.length > 0
    ? { excludedAccountIds, keptIncomeIds }
    : null;
}

/**
 * The engine input as `GET /mcp/input` sends it. Every field is named here: a column added to an
 * entity, or a key added to an engine type, reaches a token only when it is added to this mapper
 * and to the contract schema. An anonymised token gets the input after
 * `anonymiseContextPackInput`, so no account, entry or record name and no user id leave the
 * backend for it, the same rule the remote MCP tools apply to their answers. No note leaves for
 * any token: budget entries carry no `notes` key and tax records carry `notes: null`, with
 * personal details on or off (privacy policy: notes are never sent to an AI).
 */
export function toMcpInputWire(raw: BuildContextPackInput, anonymise: boolean): WireInput {
  const sendable = withoutUkAnswers(raw);
  const input = anonymise ? anonymiseContextPackInput(sendable) : sendable;
  const b = input.baseline;
  // A history row is sent only for an account in this same input (defence in depth: a row
  // mislabelled with this user's id but pointing at someone else's account never leaves).
  const closedAccounts = (input.closedAccounts ?? []).flatMap((a) =>
    typeof a.closedOn === "string" ? [{ ...toWireAccount(a), closedOn: a.closedOn }] : [],
  );
  const owned = new Set(
    [...(input.accounts ?? []), ...closedAccounts].map((a) => String(a.id ?? "")),
  );
  const facts = input.profileFacts;
  const breathingRoomChoices = toWireBreathingRoomChoices(input);
  return {
    baseline: defined({
      userId: b.userId,
      age: optionalNum(b.age),
      taxYear: b.taxYear,
      ukRegion: b.ukRegion,
      ukRegionAssumed: b.ukRegionAssumed,
      employmentStatus: b.employmentStatus,
      annualGrossSalary: num(b.annualGrossSalary),
      monthlyTakeHomeOverride: optionalNum(b.monthlyTakeHomeOverride),
      annualBonusOrSideIncome: num(b.annualBonusOrSideIncome),
      housingStatus: b.housingStatus,
      monthlyHousingCost: optionalNum(b.monthlyHousingCost),
      propertyValue: optionalNum(b.propertyValue),
      mortgageBalance: optionalNum(b.mortgageBalance),
      monthlyOtherOutgoings: optionalNum(b.monthlyOtherOutgoings),
      totalCashSavings: optionalNum(b.totalCashSavings),
      totalPensionPot: optionalNum(b.totalPensionPot),
      totalUnsecuredDebt: optionalNum(b.totalUnsecuredDebt),
      pensionContributionPct: num(b.pensionContributionPct),
      employerPensionMatchPct: num(b.employerPensionMatchPct),
      isSalarySacrifice: b.isSalarySacrifice,
      studentLoanPlan: b.studentLoanPlan,
      propertyOwnershipSharePct: num(b.propertyOwnershipSharePct),
      financialStage: b.financialStage,
      enabledModules: [...b.enabledModules],
      // Figures that are a stand-in 0, so the local pack leaves them out, as the remote one does.
      notSet: b.notSet && b.notSet.length > 0 ? [...b.notSet] : undefined,
    }),
    profileFacts: {
      annualSalary: facts?.annualSalary ?? null,
      employmentType: facts?.employmentType ?? null,
      taxRegion: facts?.taxRegion ?? null,
      studentLoanPlans: facts?.studentLoanPlans ?? null,
      pensionPercent: facts?.pensionPercent ?? null,
      isSalarySacrifice: facts?.isSalarySacrifice ?? null,
      monthlyTakeHome: facts?.monthlyTakeHome ?? null,
      housingStatus: facts?.housingStatus ?? null,
      monthlyHousingCost: facts?.monthlyHousingCost ?? null,
      // Not read since the engine reads each mortgage account's own repayment type (system audit
      // leftovers, item 3); kept as null until the column drop removes it from the contract.
      mortgageType: null,
      propertyOwnershipShare: facts?.propertyOwnershipShare ?? null,
      ...(facts?.ukRules === false && { ukRules: false }),
    },
    netWorthBasis: {
      countProperty: input.netWorthBasis.countProperty,
      countStudentLoan: input.netWorthBasis.countStudentLoan,
      countPension: input.netWorthBasis.countPension,
    },
    // Only when something is chosen, so the input of everyone else is as older clients know it.
    ...(breathingRoomChoices && { breathingRoomChoices }),
    accounts: (input.accounts ?? []).map(toWireAccount),
    // Only when there are any, so the input of everyone else is as older clients know it.
    ...(closedAccounts.length > 0 && { closedAccounts }),
    accountDetails: (input.accountDetails ?? [])
      .map((d) => ({
        accountId: String(d.accountId ?? d.account_id ?? ""),
        year: num(d.year),
        month: num(d.month),
        value: num(d.value),
        source: typeof d.source === "string" ? d.source : "manual",
      }))
      .filter((d) => owned.has(d.accountId)),
    budgetEntries: (input.budgetEntries ?? []).map((e) => ({
      id: e.id,
      category: visibleText(e.category),
      name: visibleText(e.name),
      amount: num(e.amount),
      frequency: e.frequency,
      isIncome: e.isIncome,
      isEssential: e.isEssential,
      // A joint entry counts at the user's share, as the remote tools count it (E34 C1).
      ...defined({
        ownership: ownershipOf(e.ownership),
        sharePercent: e.sharePercent === undefined ? undefined : numOrNull(e.sharePercent),
      }),
      // A row replaced with a saved detail, so the remote tools read the same budget as the web.
      ...(budgetRowLinkOf(e.linkKind) && { linkKind: budgetRowLinkOf(e.linkKind) }),
      // The account a savings or debt line reads, kept only when it is one of this user's own
      // accounts in this input (the database already guarantees it; this guards the mapping).
      ...(typeof e.linkAccountId === "string" &&
        owned.has(e.linkAccountId) && { linkAccountId: e.linkAccountId }),
      // The months it counts, only where it has them, so a local server that knows them counts the same
      // lines (one from before 22 December 2026 counts every line in every month).
      ...(e.startMonth && { startMonth: e.startMonth }),
      ...(e.endMonth && { endMonth: e.endMonth }),
      ...(e.amountChanges?.length && {
        amountChanges: e.amountChanges.map(({ month, amount }) => ({ month, amount })),
      }),
      ...(e.dueMonths?.length && { dueMonths: [...e.dueMonths] }),
      ...(e.oneOff && { oneOff: true as const }),
      ...(e.paymentDay && { paymentDay: e.paymentDay }),
    })),
    taxRecords: (input.taxRecords ?? []).map((t) => ({
      id: t.id,
      // `type` and `frequency` are plain text columns checked only on write. A stored value
      // outside the list is read the way the tax tools read it, so one old row cannot fail the
      // whole response.
      type: t.type === "income" ? ("income" as const) : ("expense" as const),
      source: t.source,
      category: visibleText(t.category),
      name: visibleText(t.name),
      amount: num(t.amount),
      frequency:
        t.frequency === "monthly" || t.frequency === "annual" ? t.frequency : ("one-off" as const),
      date: t.date,
      endDate: t.endDate ?? null,
      // Never the note, whatever the user's settings: free-text notes are never sent to an AI.
      notes: null,
    })),
    // Left out when the caller did not read the plan; null when none is saved.
    ...(input.retirementPlan !== undefined && { retirementPlan: toWirePlan(input.retirementPlan) }),
    // Left out when the caller did not read it; null when no salary is saved.
    ...(input.workplacePension !== undefined && {
      workplacePension:
        input.workplacePension === null
          ? null
          : defined({
              annualSalary: num(input.workplacePension.annualSalary),
              employeePercent: num(input.workplacePension.employeePercent),
              employerPercent: num(input.workplacePension.employerPercent),
              isSalarySacrifice: input.workplacePension.isSalarySacrifice,
              passEmployerNi: input.workplacePension.passEmployerNi,
              notSet:
                input.workplacePension.notSet && input.workplacePension.notSet.length > 0
                  ? [...input.workplacePension.notSet]
                  : undefined,
            }),
    }),
    ...(typeof input.birthYear === "number" &&
      Number.isInteger(input.birthYear) && { birthYear: input.birthYear }),
    ...(input.countLifetimeIsaBonus === true && { countLifetimeIsaBonus: true }),
  };
}

const ownershipOf = (value: unknown): "sole" | "joint" | undefined =>
  value === "joint" || value === "sole" ? value : undefined;

/**
 * The saved plan as `savedPlanInputFromRow` gives it, every field named. A field the row lacks
 * gets the value the engine falls back to, so the local figures match the remote ones.
 */
function toWirePlan(plan: RetirementSavedPlanInput | null): WirePlan | null {
  if (plan === null) {
    return null;
  }
  return {
    retirementAge: plan.retirementAge ?? null,
    planToAge: plan.planToAge ?? null,
    target: (plan.target ?? null) as WirePlan["target"],
    housingOverride: (plan.housingOverride ?? null) as WirePlan["housingOverride"],
    statePensionAge: plan.statePensionAge ?? null,
    statePensionAnnualForecastGbp: numOrNull(plan.statePensionAnnualForecastGbp),
    statePensionQualifyingYears: plan.statePensionQualifyingYears ?? null,
    growthRates: { ...(plan.growthRates ?? DEFAULT_RETIREMENT_GROWTH_CASES) },
    inflationRate: plan.inflationRate ?? DEFAULT_RETIREMENT_INFLATION_RATE,
    cashSavingsNominalRate: numOrNull(plan.cashSavingsNominalRate),
    realRentGrowthRate: plan.realRentGrowthRate ?? 0,
    excludedAccountIds: [...(plan.excludedAccountIds ?? [])],
    spendingSteps: [...(plan.spendingSteps ?? [])],
    finalSalaryPensions: [...(plan.finalSalaryPensions ?? [])],
  };
}

/**
 * What the token may do, as the local MCP server needs it. Never the owner's user id.
 * `anonymise` is the user's own setting (not showPersonalDetails), never the token's stored flag.
 */
export function toMcpInputToken(
  token: VerifiedToken,
  anonymise: boolean,
): McpInputResponse["token"] {
  return {
    id: token.tokenId ?? null,
    scopes: [...token.scopes],
    anonymizeInstitutions: anonymise,
  };
}

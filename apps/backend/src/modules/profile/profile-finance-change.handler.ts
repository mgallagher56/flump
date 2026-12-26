import {
  AgentUpdateProfileFinanceRequest,
  etagFor,
  GoalOrder,
  parseEtag,
  PROFILE_FINANCE_FIELDS,
  UpdateProfileRequest,
  usesUkRules,
} from "@flump/api-contract";
import type { FeatureKey, GoalOrderEntry, ProfileFinanceField } from "@flump/api-contract";
import {
  annualFromPayDay,
  apiPayFrequency,
  API_PAY_FREQUENCIES,
  canBeTaxPot,
  categorizeAccountType,
  payFrequencyFromApi,
  payFrequencyOrMonthly,
  salaryFromHourlyAnswers,
  heldPay,
  samePay,
} from "@flump/finance-engine";
import type { PayFrequency } from "@flump/finance-engine";
import { formatMonthYear } from "@flump/format";
import { In } from "typeorm";
import type { EntityManager, FindOptionsSelect } from "typeorm";
import { z } from "zod";
import { accountName } from "../../changes/account-name";
import type {
  ChangeHandler,
  FieldsRefusal,
  ReviewField,
  ReviewValue,
} from "../../changes/change-handler";
import { preconditionFailed } from "../../contract/etag";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { goalOrderNames } from "./goal-order-names";
import { payOf } from "./pay-history-rules";
import {
  datesNoNewPay,
  historyRefusesMonth,
  PayHistoryUndo,
  undoPayChangeIn,
} from "./pay-history-writes";
import {
  endsHourlyPay,
  payDayAmountAfter,
  payFrequencyAfter,
  twiceAMonthConflicts,
  updateProfileIn,
} from "./profile-writes";

/**
 * The financial details on the user's profile (`PROFILE_FINANCE_FIELDS`): one profile per user,
 * edit only, with no target id (staging keys it on the user). Only those fields are ever read
 * into a change set: never a name, the email, the picture or any preference.
 *
 * A Student Loan account edit in the same change set can give the profile the account's plan
 * (PP-7, account-change.handler.ts), which moves the profile's version. Profile changes are
 * applied after account changes (the account handler's commitOrder of -1), and the account edit
 * reports the profile as a record it saved again (MovedRecord), so the profile edit is claimed at
 * the version that write left, and its undo puts back the values the profile had just before it
 * (the account's plan), which the account edit's own undo then takes out.
 */

type Edit = z.infer<typeof AgentUpdateProfileFinanceRequest>;

/** An edit's undo data: the changed fields as they were, through the form's own field rules. */
const ProfileUndoSnapshot = UpdateProfileRequest.pick({
  birthYear: true,
  employmentType: true,
  annualSalary: true,
  payFrequency: true,
  paidTwiceAMonth: true,
  payBasis: true,
  hourlyRate: true,
  usualHoursAWeek: true,
  payDayAmount: true,
  monthlyTakeHome: true,
  secondIncomeMonthly: true,
  hasRentalIncome: true,
  rentalIncomeMonthly: true,
  pensionPercent: true,
  pensionEmployerPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  taxRegion: true,
  studentLoanPlans: true,
  housingStatus: true,
  monthlyHousingCost: true,
  hasMortgage: true,
  propertyOwnershipShare: true,
  monthlyOtherOutgoings: true,
  taxPotAccountId: true,
  taxPotPaymentsOnAccount: true,
  breathingRoomTargetMonths: true,
  goalOrder: true,
} satisfies Record<ProfileFinanceField, true>).extend({
  /** What the edit did to the pay history. Never in a batch view: an AI app is not told of it. */
  payHistory: PayHistoryUndo.optional(),
});

const OWN_AMOUNTS = ["monthlyHousingCost", "monthlyTakeHome", "monthlyOtherOutgoings"] as const;

const StoredUndo = ProfileUndoSnapshot.extend({
  written: z.partialRecord(z.enum(OWN_AMOUNTS), z.number().nullable()).optional(),
});

/** The profile never has a delete, so no delete snapshot is ever taken; this refuses anything. */
const NoSnapshot = z.never();

const MONEY_FIELDS: ReadonlySet<string> = new Set([
  "annualSalary",
  "hourlyRate",
  "payDayAmount",
  "monthlyTakeHome",
  "secondIncomeMonthly",
  "rentalIncomeMonthly",
  "monthlyHousingCost",
  "monthlyOtherOutgoings",
]);
const NUMBER_FIELDS: ReadonlySet<string> = new Set([
  "pensionPercent",
  "pensionEmployerPercent",
  "propertyOwnershipShare",
  "usualHoursAWeek",
  "breathingRoomTargetMonths",
]);

/**
 * The fields that together set the salary. An undo that puts back any of them puts back all of
 * them, so the restored salary always matches the restored basis, rate, hours and pay day amount (a
 * lone salary would otherwise turn hourly pay back into a typed salary).
 */
const PAY_FIELDS = [
  "annualSalary",
  "payBasis",
  "hourlyRate",
  "usualHoursAWeek",
  "payDayAmount",
] as const;

/** How often pay arrives is two fields of one answer, so an undo puts both back. */
const FREQUENCY_FIELDS = [
  "payFrequency",
  "paidTwiceAMonth",
] as const satisfies ReadonlyArray<ProfileFinanceField>;

/**
 * The answers only the UK rules read. An AI is told none of them for a person outside the UK
 * (get_profile_and_plan), so an edit of one would write over a kept answer unseen.
 */
const UK_FIELDS = [
  ...PAY_FIELDS,
  ...FREQUENCY_FIELDS,
  "pensionPercent",
  "pensionEmployerPercent",
  "isSalarySacrifice",
  "isSalarySacrificeEmployerNi",
  "taxRegion",
  "studentLoanPlans",
  "taxPotAccountId",
  "taxPotPaymentsOnAccount",
] as const satisfies ReadonlyArray<ProfileFinanceField>;

/**
 * The columns read for a change set: the financial fields, the hours log's average (read, never
 * edited here, so hourly pay works out the salary the write will save), the country (whether a
 * salary clears the typed take-home) and the version.
 */
const SELECT = Object.fromEntries(
  [...PROFILE_FINANCE_FIELDS, "loggedHoursAWeek", "country", "id", "updatedAt"].flatMap((key) =>
    // Read from the pay_frequency column, not one of its own.
    key === "paidTwiceAMonth" ? [] : [[key, true]],
  ),
) as FindOptionsSelect<UserProfile>;

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/** The financial fields of a profile row as JSON (decimals as numbers, plans as a list). */
function toPrior(row: UserProfile): JsonObject {
  return {
    birthYear: row.birthYear ?? null,
    employmentType: row.employmentType ?? null,
    annualSalary: numberOrNull(row.annualSalary),
    ...apiPayFrequency(payFrequencyOrMonthly(row.payFrequency)),
    payBasis: row.payBasis ?? "salary",
    hourlyRate: numberOrNull(row.hourlyRate),
    usualHoursAWeek: numberOrNull(row.usualHoursAWeek),
    payDayAmount: numberOrNull(row.payDayAmount),
    // Derived from the hours log, never edited here; read so hourly pay works out the same salary.
    loggedHoursAWeek: numberOrNull(row.loggedHoursAWeek),
    monthlyTakeHome: numberOrNull(row.monthlyTakeHome),
    secondIncomeMonthly: numberOrNull(row.secondIncomeMonthly),
    hasRentalIncome: Boolean(row.hasRentalIncome),
    rentalIncomeMonthly: numberOrNull(row.rentalIncomeMonthly),
    pensionPercent: numberOrNull(row.pensionPercent),
    pensionEmployerPercent: numberOrNull(row.pensionEmployerPercent),
    isSalarySacrifice: row.isSalarySacrifice ?? null,
    isSalarySacrificeEmployerNi: Boolean(row.isSalarySacrificeEmployerNi),
    taxRegion: row.taxRegion ?? null,
    studentLoanPlans: row.studentLoanPlans ? [...row.studentLoanPlans] : null,
    housingStatus: row.housingStatus ?? null,
    monthlyHousingCost: numberOrNull(row.monthlyHousingCost),
    hasMortgage: Boolean(row.hasMortgage),
    propertyOwnershipShare: numberOrNull(row.propertyOwnershipShare) ?? 100,
    monthlyOtherOutgoings: numberOrNull(row.monthlyOtherOutgoings),
    taxPotAccountId: row.taxPotAccountId ?? null,
    taxPotPaymentsOnAccount: Boolean(row.taxPotPaymentsOnAccount),
    breathingRoomTargetMonths: row.breathingRoomTargetMonths ?? null,
    goalOrder: row.goalOrder ? row.goalOrder.map(({ kind, id }) => ({ kind, id })) : null,
    // Only outside the UK, where a saved salary leaves the typed take-home alone (profile-writes)
    // and the UK answers take no edit (checkFields).
    ...(!usesUkRules(row.country) && { keepsTakeHome: true }),
  };
}

const sameValue = (a: JsonValue | undefined, b: JsonValue | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const isJsonObject = (value: JsonValue | undefined): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The profile's financial fields as stored, or null when the user has no profile row yet. */
async function storedProfile(em: EntityManager, userId: string): Promise<UserProfile | null> {
  return em.getRepository(UserProfile).findOne({ where: { userId }, select: SELECT });
}

/**
 * Student loan plans as the review shows them: the plan codes in a line, NONE for "no student
 * loan" (an empty list), null when not answered. The page names each code as Settings does.
 */
const plansValue = (value: JsonValue | undefined): ReviewValue => {
  if (!Array.isArray(value)) {
    return null;
  }
  return value.length === 0 ? "NONE" : value.map(String).join(",");
};

function reviewValue(name: string, value: JsonValue | undefined): ReviewValue {
  if (name === "studentLoanPlans") {
    return plansValue(value);
  }
  // A year is shown as it is written (1985), never with a thousands separator.
  if (name === "birthYear") {
    return typeof value === "number" ? String(value) : null;
  }
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? value
    : null;
}

const formatOf = (name: string): ReviewField["format"] =>
  MONEY_FIELDS.has(name) ? "money" : NUMBER_FIELDS.has(name) ? "number" : "text";

/** The edited fields, in the order of PROFILE_FINANCE_FIELDS. */
const editedKeys = (fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>) =>
  PROFILE_FINANCE_FIELDS.filter((key) => fields[key] !== undefined);

/**
 * The fields the write changes besides those sent: a salary saved without a take-home figure
 * clears the take-home figure in the UK (a saved salary wins there, UserProfileService slice 6).
 */
function derivedKeys(
  fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>,
  prior: JsonObject,
): Array<ProfileFinanceField> {
  return prior.keepsTakeHome !== true &&
    fields.annualSalary !== undefined &&
    fields.monthlyTakeHome === undefined
    ? ["monthlyTakeHome"]
    : [];
}

/** A field as the profile would save it: the edit's value, else the saved one. */
const merged = (
  fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>,
  prior: JsonObject,
  key: ProfileFinanceField,
): JsonValue => (fields[key] !== undefined ? (fields[key] ?? null) : (prior[key] ?? null));

const positive = (value: JsonValue): boolean => typeof value === "number" && value > 0;

/**
 * The rules the app's own forms keep between the newly editable fields, on the profile as it
 * would be saved. Each is checked only when the edit sends one of its fields, so an edit of
 * another field never fails on values saved before the rule.
 * - Housing (onboarding's housing step and the budget's housing line): a new answer to where the
 *   person lives starts with no amount, so a rent never carries over into a mortgage payment, and
 *   the edit says the amount too. Own with no mortgage has no housing payment. A housing amount
 *   needs an answer to where the person lives (the budget would otherwise presume renting).
 * - The mortgage (onboarding saves a mortgage answer whenever the person pays one): paying a
 *   mortgage means there is a mortgage.
 * - Rental income: a monthly figure is for someone with rental income.
 */
function crossFieldRefusal(
  fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>,
  prior: JsonObject,
): FieldsRefusal | null {
  const status = merged(fields, prior, "housingStatus");
  const cost = merged(fields, prior, "monthlyHousingCost");
  const statusChanges =
    fields.housingStatus !== undefined && !sameValue(fields.housingStatus, prior.housingStatus);
  if (statusChanges && fields.monthlyHousingCost === undefined) {
    return { field: "monthlyHousingCost" };
  }
  const housingEdited =
    fields.housingStatus !== undefined || fields.monthlyHousingCost !== undefined;
  if (housingEdited && status === "own_outright" && positive(cost)) {
    return { field: "monthlyHousingCost" };
  }
  if (housingEdited && status === null && positive(cost)) {
    return { field: "housingStatus" };
  }
  const hasMortgage = merged(fields, prior, "hasMortgage");
  const mortgageEdited = fields.housingStatus !== undefined || fields.hasMortgage !== undefined;
  if (mortgageEdited && status === "mortgage" && hasMortgage !== true) {
    return { field: "hasMortgage" };
  }
  const rentalEdited =
    fields.hasRentalIncome !== undefined || fields.rentalIncomeMonthly !== undefined;
  if (
    rentalEdited &&
    merged(fields, prior, "hasRentalIncome") !== true &&
    positive(merged(fields, prior, "rentalIncomeMonthly"))
  ) {
    return {
      field: fields.hasRentalIncome !== undefined ? "hasRentalIncome" : "rentalIncomeMonthly",
    };
  }
  return null;
}

/** Pay as the profile write would leave it after an edit. */
interface PayAfterEdit {
  basis: "salary" | "hourly";
  /**
   * The salary the write works out: from the rate and hours for hourly pay (null when one is
   * missing), or from an amount for one pay day the edit sends. Null when the salary is typed.
   */
  workedOutSalary: number | null;
  /** The amount for one pay day the profile then holds. */
  payDayAmount: number | null;
  /** How often pay then arrives. */
  frequency: PayFrequency;
}

const numberValue = (value: JsonValue): number | null => (typeof value === "number" ? value : null);

/** A sent amount as the write reads it: undefined when the edit leaves the field out. */
const sentNumber = (value: JsonValue | undefined): number | null | undefined =>
  value === undefined ? undefined : numberValue(value);

/** The two frequency fields as an edit sends them, each undefined when it leaves it out. */
const sentFrequency = (fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>) => ({
  payFrequency: API_PAY_FREQUENCIES.find((known) => known === fields.payFrequency),
  paidTwiceAMonth: typeof fields.paidTwiceAMonth === "boolean" ? fields.paidTwiceAMonth : undefined,
});

/**
 * How the profile write (`applyPayAnswers`) would set pay after this edit: the basis, and for
 * hourly pay the salary the rate and hours set (null when one of them is missing). A different
 * salary, or a pay day amount, sent without a basis to someone on hourly pay turns them back to a
 * salary.
 */
function payAfterEdit(
  fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>,
  prior: JsonObject,
): PayAfterEdit {
  const saved = {
    payBasis: prior.payBasis === "hourly" ? ("hourly" as const) : ("salary" as const),
    payFrequency: payFrequencyFromApi(prior),
    annualSalary: numberValue(prior.annualSalary ?? null),
    payDayAmount: numberValue(prior.payDayAmount ?? null),
  };
  const sent = {
    annualSalary: sentNumber(fields.annualSalary),
    payDayAmount: sentNumber(fields.payDayAmount),
    ...sentFrequency(fields),
  };
  const frequency = payFrequencyAfter(saved.payFrequency, sent);
  const hourlyAfter =
    fields.payBasis === undefined
      ? saved.payBasis === "hourly" && !endsHourlyPay(saved, sent)
      : fields.payBasis === "hourly";
  const basis = hourlyAfter ? "hourly" : "salary";
  const payDayAmount = payDayAmountAfter(saved, sent, basis);
  const workedOutSalary =
    basis === "hourly"
      ? salaryFromHourlyAnswers({
          payBasis: "hourly",
          hourlyRate: numberValue(merged(fields, prior, "hourlyRate")),
          usualHoursAWeek: numberValue(merged(fields, prior, "usualHoursAWeek")),
          loggedHoursAWeek: numberValue(prior.loggedHoursAWeek ?? null),
        })
      : typeof sent.payDayAmount === "number"
        ? annualFromPayDay(sent.payDayAmount, frequency)
        : null;
  return { basis, workedOutSalary, payDayAmount, frequency };
}

/** An edit of any pay field; the frequency too, as it can clear an amount for one pay day. */
const touchesPay = (fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>) =>
  [...FREQUENCY_FIELDS, ...PAY_FIELDS].some((key) => fields[key] !== undefined);

/**
 * The profile write's pay rules, checked at staging so a bad edit is refused on its own field
 * rather than failing at commit: hourly pay needs a rate and usual hours, and takes no amount for a
 * pay day. A salary an agent sends with an explicit hourly basis, or with an amount for a pay day,
 * must be the one they set (the write would replace any other), so the agent hears its figure was
 * wrong instead of seeing a different one saved.
 */
function payRefusal(
  fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>,
  prior: JsonObject,
): FieldsRefusal | null {
  if (!touchesPay(fields)) {
    return null;
  }
  if (twiceAMonthConflicts(sentFrequency(fields))) {
    return { field: "paidTwiceAMonth" };
  }
  const { basis, workedOutSalary } = payAfterEdit(fields, prior);
  const salaryWrong =
    fields.annualSalary !== undefined && !sameValue(fields.annualSalary, workedOutSalary);
  if (basis !== "hourly") {
    return workedOutSalary !== null && salaryWrong ? { field: "annualSalary" } : null;
  }
  if ((fields.payDayAmount ?? null) !== null) {
    return { field: "payDayAmount" };
  }
  if (workedOutSalary === null) {
    return {
      field: merged(fields, prior, "hourlyRate") === null ? "hourlyRate" : "usualHoursAWeek",
    };
  }
  return fields.payBasis === "hourly" && salaryWrong ? { field: "annualSalary" } : null;
}

/**
 * The values the write changes besides those sent, for the review: the salary that hourly pay or a
 * pay day amount sets (and the typed take-home it clears), the basis a typed salary turns back, the
 * pay day amount the write clears and the other half of how often pay arrives.
 */
function payDerivedValues(
  fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>,
  prior: JsonObject,
): Partial<Record<ProfileFinanceField, JsonValue>> {
  if (!touchesPay(fields)) {
    return {};
  }
  const { basis, workedOutSalary, payDayAmount, frequency } = payAfterEdit(fields, prior);
  const derived: Partial<Record<ProfileFinanceField, JsonValue>> = {};
  const frequencyAfter = apiPayFrequency(frequency);
  const frequencyBefore = apiPayFrequency(payFrequencyFromApi(prior));
  for (const key of FREQUENCY_FIELDS) {
    if (fields[key] === undefined && frequencyAfter[key] !== frequencyBefore[key]) {
      derived[key] = frequencyAfter[key];
    }
  }
  if (fields.payBasis === undefined && basis !== (prior.payBasis ?? "salary")) {
    derived.payBasis = basis;
  }
  if (fields.payDayAmount === undefined && !sameValue(payDayAmount, prior.payDayAmount)) {
    derived.payDayAmount = payDayAmount;
  }
  if (
    workedOutSalary !== null &&
    fields.annualSalary === undefined &&
    !sameValue(workedOutSalary, prior.annualSalary)
  ) {
    derived.annualSalary = workedOutSalary;
    if (prior.keepsTakeHome !== true && fields.monthlyTakeHome === undefined) {
      derived.monthlyTakeHome = null;
    }
  }
  return derived;
}

const heldPayOf = (values: JsonObject) =>
  heldPay(
    {
      payBasis: values.payBasis === "hourly" ? "hourly" : "salary",
      hourlyRate: numberValue(values.hourlyRate ?? null),
      annualSalary: numberValue(values.annualSalary ?? null),
      monthlyTakeHome: numberValue(values.monthlyTakeHome ?? null),
    },
    values.keepsTakeHome !== true,
  );

const NO_SUCH_MONTH: FieldsRefusal = { field: "payPaidFrom" };

function datedPayOf(
  fields: Readonly<Partial<Record<ProfileFinanceField | "payPaidFrom", JsonValue>>>,
  prior: JsonObject,
) {
  const month = fields.payPaidFrom;
  if (typeof month !== "string") {
    return null;
  }
  const after: JsonObject = { ...prior };
  for (const key of derivedKeys(fields, prior)) {
    after[key] = null;
  }
  Object.assign(after, payDerivedValues(fields, prior));
  for (const key of editedKeys(fields)) {
    after[key] = fields[key] ?? null;
  }
  return { before: heldPayOf(prior), after: heldPayOf(after), month };
}

const potOf = (change: Pick<StagedChange, "fields">): string | null => {
  const id = change.fields?.taxPotAccountId;
  return typeof id === "string" ? id.toLowerCase() : null;
};

async function taxPotRefused(em: EntityManager, userId: string, id: string | null) {
  if (id === null) {
    return null;
  }
  const account = await em.getRepository(Account).findOne({ where: { id, userId } });
  return account && canBeTaxPot(account)
    ? null
    : ({ code: "account_not_countable", field: "taxPotAccountId" } satisfies FieldsRefusal);
}

const orderOf = (value: JsonValue | undefined): ReadonlyArray<GoalOrderEntry> =>
  GoalOrder.nullish().parse(value) ?? [];

const orderLines = (value: JsonValue | undefined, names: JsonObject): ReviewValue =>
  orderOf(value)
    .map(({ kind, id }, at) => `${at + 1}. ${String(names[`${kind}:${id}`] ?? MISSING_GOAL)}`)
    .join("\n") || null;

const MISSING_GOAL = "A goal or debt no longer listed";

const orderReads = (em: EntityManager) => ({
  goals: em.getRepository(AccountGoal),
  accounts: em.getRepository(Account),
});

const NOT_IN_ORDER: FieldsRefusal = { code: "target_not_found", field: "goalOrder" };

async function orderRefused(em: EntityManager, userId: string, value: JsonValue | undefined) {
  const order = orderOf(value);
  if (order.length === 0) {
    return null;
  }
  const names = await goalOrderNames(orderReads(em), userId, order);
  return order.every(({ kind, id }) => names.has(`${kind}:${id}`)) ? null : NOT_IN_ORDER;
}

const RETYPES = ["type", "accountSubtype", "childMoney"] as const;

function accountsMoved(changes: ReadonlyArray<StagedChange>) {
  const idsOf = (moves: (change: StagedChange) => boolean) =>
    new Set(
      changes.flatMap((change) =>
        change.kind === "account" && change.targetId && moves(change)
          ? [change.targetId.toLowerCase()]
          : [],
      ),
    );
  return {
    deleted: idsOf(({ action }) => action === "delete"),
    closed: idsOf(({ fields }) => fields?.closed === true),
    retyped: idsOf(({ fields = {} }) => RETYPES.some((key) => fields[key] !== undefined)),
  };
}

const noLongerDebts = (changes: ReadonlyArray<StagedChange>) =>
  changes.flatMap(({ kind, targetId, fields }) =>
    kind === "account" &&
    targetId &&
    typeof fields?.type === "string" &&
    categorizeAccountType(fields.type) !== "debt"
      ? [targetId.toLowerCase()]
      : [],
  );

async function orderLosesOne(
  em: EntityManager,
  userId: string,
  { fields }: StagedChange,
  changes: ReadonlyArray<StagedChange>,
): Promise<boolean> {
  const order = orderOf(fields?.goalOrder);
  const { deleted, closed } = accountsMoved(changes);
  const accounts = new Set([...deleted, ...closed]);
  const debtsLost = new Set([...accounts, ...noLongerDebts(changes)]);
  const goalsLost = new Set(
    changes.flatMap(({ kind, action, targetId, fields: sent }) =>
      kind === "savings_goal" && targetId && (action === "delete" || sent?.targetAmount === null)
        ? [targetId.toLowerCase()]
        : [],
    ),
  );
  if (order.some(({ kind, id }) => (kind === "goal" ? goalsLost : debtsLost).has(id))) {
    return true;
  }
  const goalIds = order.flatMap(({ kind, id }) => (kind === "goal" ? [id] : []));
  return (
    goalIds.length > 0 &&
    accounts.size > 0 &&
    (await em
      .getRepository(AccountGoal)
      .exists({ where: { userId, id: In(goalIds), accountId: In([...accounts]) } }))
  );
}

const AREA_SET: Partial<Record<ProfileFinanceField, FeatureKey>> = {
  taxPotAccountId: "taxPot",
  taxPotPaymentsOnAccount: "taxPot",
  breathingRoomTargetMonths: "breathingRoomTarget",
  goalOrder: "goalsInOrder",
};

export const profileFinanceHandler: ChangeHandler<never, Edit, never> = {
  kind: "profile_finance",
  shortIdKind: null,
  singleton: true,
  // No commitOrder of its own (0): account changes already go first (-1), so a Student Loan
  // account edit that gives the profile its plan, and reports that write (MovedRecord), comes
  // before the profile edit, which is claimed at the version it left.
  actions: ["edit"],
  addSchema: null,
  editSchema: AgentUpdateProfileFinanceRequest,
  snapshotSchema: NoSnapshot,
  refFields: { taxPotAccountId: "account" },
  nestedRefs: [
    {
      field: "goalOrder",
      key: "id",
      kindKey: "kind",
      kinds: { goal: "savings_goal", debt: "account" },
    },
  ],

  parentOf(change) {
    const id = potOf(change);
    return id === null ? null : { kind: "account", id };
  },

  areasSet({ fields = {} }) {
    return editedKeys(fields).flatMap((key) => AREA_SET[key] ?? []);
  },

  needsPlus: ({ fields = {} }) => orderOf(fields.goalOrder).length > 0,

  async listIds() {
    return [];
  },

  async loadForStage(em, userId, targetId) {
    // Keyed on the user, never on an id from the agent.
    if (targetId !== userId) {
      return null;
    }
    // The profile row is created on the user's first read of their profile; a user without one
    // has nothing for an edit to be checked against.
    const row = await storedProfile(em, userId);
    return row ? { etag: etagFor(row.updatedAt), prior: toPrior(row) } : null;
  },

  async checkFields(em, userId, change) {
    if (change.action !== "edit") {
      return null;
    }
    const { fields, prior } = change;
    // First, so no refusal below depends on a saved answer the AI is not told.
    const ukField =
      prior.keepsTakeHome === true ? UK_FIELDS.find((key) => fields[key] !== undefined) : undefined;
    if (ukField) {
      return { field: ukField };
    }
    // The pension details form: the employer adds its National Insurance only with salary
    // sacrifice (unticking salary sacrifice unticks it). Checked only when the edit sends one of
    // the two, so an edit of another field never fails on a pair saved before this rule.
    const pensionMethod =
      fields.isSalarySacrifice !== undefined || fields.isSalarySacrificeEmployerNi !== undefined;
    const sacrifice =
      fields.isSalarySacrifice !== undefined ? fields.isSalarySacrifice : prior.isSalarySacrifice;
    const employerNi =
      fields.isSalarySacrificeEmployerNi !== undefined
        ? fields.isSalarySacrificeEmployerNi
        : prior.isSalarySacrificeEmployerNi;
    if (pensionMethod && employerNi === true && sacrifice !== true) {
      return { field: "isSalarySacrificeEmployerNi" };
    }
    // The profile's own rule: a year of birth no later than this year (the schema allows 2100).
    if (typeof fields.birthYear === "number" && fields.birthYear > new Date().getUTCFullYear()) {
      return { field: "birthYear" };
    }
    const sameOrder =
      fields.goalOrder !== undefined &&
      editedKeys(fields).length === 1 &&
      sameValue([...orderOf(fields.goalOrder)], [...orderOf(prior.goalOrder)]);
    if (sameOrder) {
      return { code: "no_change" };
    }
    const dated = datedPayOf(fields, prior);
    return (
      payRefusal(fields, prior) ??
      crossFieldRefusal(fields, prior) ??
      (dated && datesNoNewPay(dated) ? NO_SUCH_MONTH : null) ??
      (await taxPotRefused(em, userId, fields.taxPotAccountId ?? null)) ??
      (await orderRefused(em, userId, fields.goalOrder))
    );
  },

  async recheck(em, userId, change) {
    const dated = datedPayOf(change.fields ?? {}, change.prior ?? {});
    if (dated && (datesNoNewPay(dated) || (await historyRefusesMonth(em, userId, dated)))) {
      return NO_SUCH_MONTH;
    }
    return (
      (await taxPotRefused(em, userId, potOf(change))) ??
      (await orderRefused(em, userId, change.fields?.goalOrder))
    );
  },

  async checkSet(em, userId, change, scope) {
    const moved = accountsMoved(scope.changes);
    const pot = potOf(change);
    if (pot !== null && moved.retyped.has(pot)) {
      return { code: "retyped_in_set", field: "taxPotAccountId" };
    }
    const potBefore = change.prior?.taxPotAccountId;
    if (
      change.fields?.taxPotAccountId !== undefined &&
      typeof potBefore === "string" &&
      moved.deleted.has(potBefore)
    ) {
      return { code: "retyped_in_set", field: "taxPotAccountId" };
    }
    return (await orderLosesOne(em, userId, change, scope.changes)) ? NOT_IN_ORDER : null;
  },

  async findDuplicate() {
    return false;
  },

  async applyAdd() {
    throw new Error("The profile has no add");
  },

  async applyEdit(em, userId, _id, fields, expected) {
    const written = await updateProfileIn(em, userId, fields, expected);
    return {
      updatedAt: written.saved.updatedAt,
      undo: {
        before: toPrior(written.before),
        after: toPrior(written.saved),
        ...(written.payHistory && { payHistory: written.payHistory }),
      },
    };
  },

  editSnapshot(prior, edited, applied) {
    // The values just before the write: the claim came first, and an account edit earlier in the
    // same commit may have given the profile a student loan plan since staging. Every field the
    // write changed is kept, the take-home figure a salary cleared included, so the undo puts
    // the profile back exactly.
    const before = isJsonObject(applied?.before) ? applied.before : prior;
    const after = isJsonObject(applied?.after) ? applied.after : null;
    const keys = new Set<ProfileFinanceField>(editedKeys(edited));
    for (const key of PROFILE_FINANCE_FIELDS) {
      if (after && !sameValue(before[key], after[key])) {
        keys.add(key);
      }
    }
    if (FREQUENCY_FIELDS.some((key) => keys.has(key))) {
      for (const key of FREQUENCY_FIELDS.filter((field) => field in before)) {
        keys.add(key);
      }
    }
    if (PAY_FIELDS.some((key) => keys.has(key))) {
      // Only fields the row had: a change set staged before these columns has none of them.
      for (const key of PAY_FIELDS.filter((field) => field in before)) {
        keys.add(key);
      }
      // The undo sends the salary back, and a salary saved without a take-home figure clears it:
      // the take-home figure goes back with it, as it was.
      if ("monthlyTakeHome" in before) {
        keys.add("monthlyTakeHome");
      }
    }
    const snapshot: JsonObject = {};
    for (const key of PROFILE_FINANCE_FIELDS) {
      if (keys.has(key)) {
        snapshot[key] = before[key] ?? null;
      }
    }
    const amounts = OWN_AMOUNTS.filter((key) => keys.has(key));
    if (after && amounts.length === keys.size) {
      snapshot.written = Object.fromEntries(amounts.map((key) => [key, after[key] ?? null]));
    }
    if (applied?.payHistory !== undefined) {
      snapshot.payHistory = applied.payHistory;
    }
    return snapshot;
  },

  async settleUndo(em, userId, entry) {
    // The hours log (pay_hours_entry, commitOrder 2) saves the profile after its edit, so the
    // version the commit ended with can be later than the one the edit wrote. The undo checks that
    // version, as the invoicing settings do.
    const row = await storedProfile(em, userId);
    const written = parseEtag(entry.writtenEtag ?? "");
    if (!row || !written || row.updatedAt.getTime() === written.getTime()) {
      return entry;
    }
    return { ...entry, writtenEtag: etagFor(row.updatedAt) };
  },

  async undoEdit(em, userId, _id, raw, expected) {
    const { written: wrote, payHistory, ...fields } = StoredUndo.parse(raw);
    const row = await em
      .getRepository(UserProfile)
      .findOne({ where: { userId }, lock: { mode: "for_no_key_update" } });
    if (!wrote || row?.updatedAt.getTime() === expected.getTime()) {
      const written = await updateProfileIn(em, userId, fields, expected, { undoing: true });
      if (payHistory) {
        await undoPayChangeIn(em, userId, payHistory);
      }
      return { updatedAt: written.saved.updatedAt };
    }
    const now = row ? toPrior(row) : {};
    const back = OWN_AMOUNTS.filter(
      (key) => typeof wrote[key] === "number" && sameValue(now[key], wrote[key]),
    );
    if (!row || back.length === 0) {
      throw preconditionFailed();
    }
    const amounts = Object.fromEntries(back.map((key) => [key, fields[key] ?? null]));
    const written = await updateProfileIn(em, userId, amounts, undefined, { undoing: true });
    if (payHistory && !samePay(payOf(written.before), payOf(written.saved))) {
      await undoPayChangeIn(em, userId, payHistory);
    }
    return { updatedAt: written.saved.updatedAt };
  },

  async applyDelete() {
    throw new Error("The profile has no delete");
  },

  async restore() {
    return "kept";
  },

  async reviewContext(em, userId, change, current) {
    const fields = change.fields ?? {};
    const before = current ?? change.prior ?? {};
    const sides = [before, fields];
    const order = fields.goalOrder === undefined ? [] : sides.flatMap((s) => orderOf(s.goalOrder));
    return {
      ...(fields.taxPotAccountId !== undefined && {
        potBefore: await accountName(em, userId, before.taxPotAccountId),
        potAfter: await accountName(em, userId, fields.taxPotAccountId),
      }),
      ...(order.length > 0 && {
        order: Object.fromEntries(await goalOrderNames(orderReads(em), userId, order)),
      }),
    };
  },

  project(change: StagedChange, current: JsonObject | null, context?: JsonObject | null) {
    const fields = change.fields ?? {};
    const before = current ?? change.prior ?? {};
    const derivedPay = payDerivedValues(fields, before);
    const shown = new Set<ProfileFinanceField>([
      ...editedKeys(fields),
      ...derivedKeys(fields, before),
      ...PROFILE_FINANCE_FIELDS.filter((key) => key in derivedPay),
    ]);
    const rows: Array<ReviewField> = [];
    for (const name of PROFILE_FINANCE_FIELDS) {
      if (!shown.has(name)) {
        continue;
      }
      if (name === "taxPotAccountId") {
        const { potBefore = null, potAfter = null } = context ?? {};
        rows.push({
          name: "taxPotAccount",
          before: reviewValue(name, potBefore),
          after: reviewValue(name, potAfter),
          format: "text",
        });
        continue;
      }
      if (name === "goalOrder") {
        const names = isJsonObject(context?.order) ? context.order : {};
        rows.push({
          name,
          before: orderLines(before.goalOrder, names),
          after: orderLines(fields.goalOrder, names),
          format: "text",
        });
        continue;
      }
      // A take-home figure the salary clears is shown only when there is one to clear.
      const after = name in fields ? fields[name] : (derivedPay[name] ?? null);
      if (
        !(name in fields) &&
        (derivedPay[name] ?? null) === null &&
        reviewValue(name, before[name]) === null
      ) {
        continue;
      }
      rows.push({
        name,
        before: reviewValue(name, before[name]),
        after: reviewValue(name, after),
        format: formatOf(name),
      });
    }
    if (typeof fields.payPaidFrom === "string") {
      rows.push({
        name: "payPaidFrom",
        before: null,
        after: formatMonthYear(`${fields.payPaidFrom}-01`, { month: "long" }),
        format: "text",
      });
    }
    return { title: "Your details", fields: rows };
  },
};

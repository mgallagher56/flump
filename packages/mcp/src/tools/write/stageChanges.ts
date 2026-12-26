import { AI_DATA_SET_NAME, kindsWritten } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { ANONYMOUS_CATEGORY_GROUP, MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import {
  budgetLinkDataSets,
  changeKindDataSet,
  dataSetOn,
  GOAL_ORDER_DATA_SETS,
} from "../../data-access.js";
import type { McpDataAccess } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { MCP_CHANGE_ACTIONS, MCP_CHANGE_KINDS } from "../../types.js";
import type { McpStageChangesInput, McpStagedChange } from "../../types.js";
import {
  batchIdSchema,
  importBatchResult,
  importRef,
  MAX_IMPORT_ROWS,
  moreSchema,
  requireImports,
  toBatchResult,
} from "./common.js";

/** A short id from a list tool (such as wl_3f9a0c2b1d4e). Never free text. */
const recordId = z.string().regex(/^[a-z]{2,8}_[0-9a-f]{6,32}$/, "must be an id from a list tool");
/** A field value `defaults` may share: never a list or an object, which would grow with each add. */
const sharedValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
/** The version a list tool returned with the record. */
const recordVersion = z.string().max(64);

/** The most text shared fields may add to one call, once copied into every add they reach. */
const MAX_SHARED_FIELDS_CHARS = 1_000_000;

/** Kinds the user has one of: only edited, with no id. */
const SINGLETON_KINDS: ReadonlySet<string> = new Set([
  "invoicing_settings",
  "retirement_plan",
  "profile_finance",
]);

/**
 * The read tools each kind's ids, versions and values come from. A host that hides any of them
 * from a caller (isToolAvailable) hides the kind too: stage_changes refuses it, so an agent never
 * stages changes to records it cannot read. A retirement plan also goes with the retirement tools,
 * so a host hiding retirement hides the plan's edits.
 */
export const KIND_READ_TOOLS = {
  work_log: ["list_work_log"],
  tax_record: ["list_tax_records"],
  budget_entry: ["list_budget_entries"],
  invoice: ["list_invoices"],
  invoicing_settings: ["list_invoices"],
  account: ["list_accounts"],
  balance: ["list_balances"],
  savings_goal: ["list_savings_goals"],
  retirement_plan: ["get_profile_and_plan", "get_retirement_picture"],
  profile_finance: ["get_profile_and_plan"],
  pay_hours_entry: ["list_hours_log"],
  debt_payoff_goal: ["get_debt_overview"],
  business_cost: ["list_business"],
  business_payment: ["list_business"],
  check_in: ["list_check_ins"],
} as const satisfies Record<(typeof MCP_CHANGE_KINDS)[number], ReadonlyArray<string>>;

/**
 * Refuses the call when a change is of a kind whose read tool the host hides from this caller:
 * the whole call fails before anything is staged, naming the change's kind field only.
 */
function refuseHiddenKinds(
  changes: ReadonlyArray<Pick<McpStagedChange, "kind" | "fields">>,
  isToolAvailable: ((toolName: string) => boolean) | undefined,
): void {
  if (!isToolAvailable) {
    return;
  }
  const index = changes.findIndex(
    (c) => !kindsWritten(c).every((kind) => KIND_READ_TOOLS[kind].every(isToolAvailable)),
  );
  if (index !== -1) {
    throw new FlumpToolError("INVALID_ARGUMENT", "This kind of record is not available.", {
      hint: "Stage only kinds whose list tools you can call.",
      field: `changes.${index}.kind`,
    });
  }
}

/**
 * Refuses the call when a change is of a kind whose data set the user has not shared with AI
 * (AI data access, 20 Dec 2026): the whole call fails before anything is staged, naming the
 * change's kind field and the set. A context with no data access refuses every kind.
 */
function refuseKindsNotShared(
  changes: ReadonlyArray<Pick<McpStagedChange, "kind" | "fields">>,
  ctx: { dataAccess?: McpDataAccess },
): void {
  for (const [index, change] of changes.entries()) {
    const set = kindsWritten(change)
      .map(changeKindDataSet)
      .find((needed) => !dataSetOn(ctx, needed));
    if (set === undefined) {
      continue;
    }
    throw new FlumpToolError(
      "INVALID_ARGUMENT",
      `The user has not shared "${AI_DATA_SET_NAME[set]}" with AI, so this kind of record cannot be changed.`,
      {
        hint: 'Stage only kinds from data sets the user has shared. They can turn one on in Flump, in Connect AI under "What AI can use".',
        field: `changes.${index}.kind`,
      },
    );
  }
}

function linkDataSets({
  kind,
  fields = {},
}: Pick<McpStagedChange, "kind" | "fields">): ReadonlyArray<{ field: string; set: AiDataSet }> {
  const needs = (field: string, sets: ReadonlyArray<AiDataSet>) =>
    field in fields ? sets.map((set) => ({ field, set })) : [];
  switch (kind) {
    case "tax_record":
      return needs("accountId", ["accounts"]);
    case "profile_finance":
      return [
        ...needs("taxPotAccountId", ["accounts"]),
        ...needs("goalOrder", GOAL_ORDER_DATA_SETS),
      ];
    case "budget_entry": {
      const { linkKind } = fields;
      return needs(
        "linkAccountId",
        linkKind === "savings" || linkKind === "debt"
          ? budgetLinkDataSets(linkKind, null)
          : ["accounts", "debt"],
      );
    }
    default:
      return [];
  }
}

function refuseHiddenLinks(
  changes: ReadonlyArray<Pick<McpStagedChange, "kind" | "fields">>,
  ctx: { dataAccess?: McpDataAccess },
): void {
  for (const [index, change] of changes.entries()) {
    const hidden = linkDataSets(change).find(({ set }) => !dataSetOn(ctx, set));
    if (hidden !== undefined) {
      const { field, set } = hidden;
      throw new FlumpToolError(
        "INVALID_ARGUMENT",
        `The user has not shared "${AI_DATA_SET_NAME[set]}" with AI, so ${field === "goalOrder" ? "this order" : "this link"} cannot be changed.`,
        {
          hint: `Leave ${field} out. The user can share more in Flump, in Connect AI under "What AI can use".`,
          field: `changes.${index}.fields.${field}`,
        },
      );
    }
  }
}

/**
 * Flump counts spending as essential unless told otherwise, which moves Breathing room. An add of
 * spending says which it is, so the default is never taken without a word.
 */
function refuseUnsaidEssential(
  changes: ReadonlyArray<Pick<McpStagedChange, "kind" | "action" | "fields">>,
): void {
  const index = changes.findIndex(
    ({ kind, action, fields = {} }) =>
      kind === "budget_entry" &&
      action === "add" &&
      fields.isIncome !== true &&
      typeof fields.linkKind !== "string" &&
      typeof fields.isEssential !== "boolean",
  );
  if (index !== -1) {
    throw new FlumpToolError("INVALID_ARGUMENT", "Spending needs isEssential.", {
      hint: "Send isEssential true for needs such as bills and food, false for wants and savings. Ask the user when it is unclear.",
      field: `changes.${index}.fields.isEssential`,
    });
  }
}

const HIDDEN_CATEGORY = new RegExp(`^${ANONYMOUS_CATEGORY_GROUP} \\d+$`, "i");

function refuseHiddenCategory(
  changes: ReadonlyArray<Pick<McpStagedChange, "kind" | "fields">>,
): void {
  const index = changes.findIndex(
    ({ kind, fields = {} }) =>
      kind === "budget_entry" &&
      typeof fields.category === "string" &&
      HIDDEN_CATEGORY.test(fields.category.trim()),
  );
  if (index !== -1) {
    throw new FlumpToolError("INVALID_ARGUMENT", "That category name is a stand-in.", {
      hint: "The user hides the names of their own categories. Ask them for the name, or leave category out of an edit.",
      field: `changes.${index}.fields.category`,
    });
  }
}

/** Each add with the fields its kind shares, refused before copying when that would be too much. */
function withSharedFields<T extends Pick<McpStagedChange, "kind" | "action" | "fields">>(
  changes: ReadonlyArray<T>,
  defaults: Partial<Record<McpStagedChange["kind"], McpStagedChange["fields"]>> = {},
): Array<T> {
  const sizes = new Map(
    Object.entries(defaults).map(([kind, fields]) => [kind, JSON.stringify(fields ?? {}).length]),
  );
  const added = changes.reduce(
    (sum, c) => sum + (c.action === "add" ? (sizes.get(c.kind) ?? 0) : 0),
    0,
  );
  if (added > MAX_SHARED_FIELDS_CHARS) {
    throw new FlumpToolError("LIMIT_EXCEEDED", "defaults is too long for this many adds.", {
      hint: "Send fewer adds in this call, or keep long text on the changes that need it.",
      field: "defaults",
    });
  }
  return changes.map((c) => {
    const shared = c.action === "add" ? defaults[c.kind] : undefined;
    return shared ? { ...c, fields: { ...shared, ...c.fields } } : c;
  });
}

/**
 * An edit or delete names its record by id and version; an add names no record; an edit of a
 * singleton (invoicing settings) names no id, and a null version when none is saved yet. Refused at the schema, so the whole call fails
 * before anything is staged. The server checks the same rules per row (missing_target,
 * unknown_field, kind_not_available) for callers other than this tool.
 */
function requireTargetForEditAndDelete(
  change: {
    kind: string;
    action: (typeof MCP_CHANGE_ACTIONS)[number];
    id?: string;
    version?: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  if (SINGLETON_KINDS.has(change.kind)) {
    if (change.action !== "edit") {
      ctx.addIssue({ code: "custom", path: ["action"], message: `${change.kind} is edit only` });
    }
    if (change.id !== undefined) {
      ctx.addIssue({ code: "custom", path: ["id"], message: `${change.kind} has no id` });
    }
    if (change.version === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["version"],
        message: "an edit needs version (null when the read tool gave null)",
      });
    }
    return;
  }
  for (const key of ["id", "version"] as const) {
    const present = typeof change[key] === "string";
    if (change.action === "add" && change[key] !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: `an add has no ${key}`,
      });
    } else if (change.action !== "add" && !present) {
      const article = change.action === "edit" ? "an" : "a";
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: `${article} ${change.action} needs ${key}`,
      });
    }
  }
}

/**
 * Stages proposed adds, edits and deletes of the user's records as a change set for the user to
 * review in Flump (change-set spec, PR C). It never applies anything: the server stores the
 * change set and touches no live data, and only the user saves ticked rows, and confirms deletes,
 * in Flump. The result carries refs, codes and counts only; staged fields are passed to the server
 * as data and never echoed.
 */
export const stageChanges = defineFlumpTool({
  name: "stage_changes",
  title: "Stage changes for review",
  description:
    "Stages proposed changes to the user's records (adds, edits and deletes) as a change set for the user to review in Flump. Nothing is saved: the user opens reviewUrl, ticks the rows they want and saves them there. Deletes are confirmed by the user in Flump only, and a tax record with a receipt cannot be deleted. Only draft invoices can be added, edited or deleted. To propose issuing a saved draft, edit it with status issued and no other field. To propose that an issued invoice was paid, edit it with status paid and paidDate only. The same edit on a draft issues it and marks it as paid. To propose that its income goes to Self Assessment too, add addToSelfAssessment true to the paid edit, or send it alone for an invoice already paid with inSelfAssessment false. That adds the subtotal, without VAT, as self-employed income on the paid date: check list_tax_records first, so income already there is not counted twice, and never add a tax_record for the same money. Only propose these when the user says so. They start unticked, and the user confirms a warning in Flump. An agent cannot send or void an invoice, change a paid date or undo a payment. A draft added in this set must be saved first. A new draft takes the next invoice number when the user saves it. Send invoiceNumber only for an invoice the user says already went out with that number, exactly as it was sent. Each draft can have its own, so one set can hold several prefixes. A number another invoice has, void ones included, is refused here (number_taken) or in the review. A number freed in this set cannot be reused in it. A change to the business name, email, address or VAT number in the invoicing settings starts unticked, and the user must confirm a warning in Flump that every invoice, issued ones included, will print the new details. Send those details in an invoicing_settings edit with no other setting (else separate_change). A work log entry can be on one invoice only, so two invoices in a change set cannot name the same entry. A tax record's accountId says which account it is about: a let property or its mortgage for a rental record, a savings or investment account for savings, and a pension for personal_pension. Send null to end the link. A new source or category that no longer fits the account is refused unless the same edit changes accountId too. A linked budget line takes no amount of its own (send 0 in an add). linkKind savings goes on a line in category savings and reads the monthly amount paid into a savings or investment account. linkKind debt goes on a line in category debt and reads the monthly payment on a card, loan or overdraft. Both need linkAccountId in the same change, and one account can be on one line only (else locked). An edit that would drop saved dates without saying so is refused with the field at fault: with amountChanges saved, send that list again with a new amount, frequency or linkKind; with dueMonths or oneOff saved, send them with a new frequency or linkKind; end a oneOff with startMonth and endMonth in the same edit (null for none); and send paymentDay null where the entry can no longer have one. Dates, yearly bills, spendingSteps, finalSalaryPensions, the tax pot, breathingRoomTargetMonths and goalOrder need those areas to be open to the user in Flump. A category is a built-in one (housing, bills, expenses, savings, debt, income) or one of the user's own: a new name makes a new category, so use one only when the user wants it. account is edit and delete only (add accounts with stage_import): a bank-connected account cannot be deleted, closed, renamed or change type, a property cannot be deleted while a mortgage is on it, and a property or mortgage cannot change type. Deleting an account deletes its balances and savings goals too; the user can undo it for 30 days. Closing one keeps its months, sets its balance and monthly amount to zero from today, turns a budget line that reads it into a plain line of zero and stops it being shared with a household. Close an account the user no longer has, and delete one only when it was a mistake. No other change to it, or to its balances, can be in the same set as closing it or opening it again. balance is one month-end balance: a month that already has one takes an edit, and on a bank-connected account only the current month and months before the bank's first one can be added or edited, and none deleted. pay_hours_entry is one stretch of the hours log for hourly pay (a week or a month, up to 31 days): it must have ended by today, may share no day with another stretch, and needs how the user is paid saved first; saving it works out the logged hours average and, for hourly pay, the salary again. debt_payoff_goal is the month a credit card, loan or mortgage is to be paid off by (never a student loan), one per debt: a debt that already has one takes an edit. Savings goals cannot be set on cards, loans or mortgages. business_cost is something the user's own company pays for, and business_payment is a payment it made or the user made for it: neither touches the user's own budget, and neither is a tax record. Both need the business to be named in Flump first (hasBusiness in list_business), and an add before that is refused as kind_not_available. Never add a payment because a cost is due: only when the user says it was paid. The costId of a business_payment can be the ref of a business_cost add sent in this call or earlier in the batch, and the user can then save the payment only with that cost. A payment with a receipt cannot be deleted, and a receipt cannot be attached here. Deleting a cost keeps its payments. check_in finishes the check-in for this month and is add only: its month is thisMonth.month from list_check_ins. Send it last, after a balance for every account in thisMonth.accountsToRecord, in the same batch (else balances_missing). Each balance is a figure the user gave you or said has not changed. Saving the check-in needs those balances saved with it. A check_in cannot be in a batch with stage_import accounts (else separate_change): have the user save those first, and send the balances of saved accounts here. The same goes for an account being opened again in the set. Take each id and version from the kind's list tool (work_log: list_work_log, tax_record: list_tax_records, budget_entry: list_budget_entries, invoice: list_invoices, account: list_accounts, balance: list_balances, savings_goal: list_savings_goals, pay_hours_entry: list_hours_log, debt_payoff_goal: payoffGoals in get_debt_overview, business_cost and business_payment: list_business); an edit or delete must carry both the record's id and its version, and an add carries neither. invoicing_settings is edit only, with no id; its version is settingsVersion from list_invoices, null included. retirement_plan and profile_finance are edit only, with no id; take their values and versions, null included, from get_profile_and_plan. profile_finance changes only the financial details listed below: names, email, picture, currency, country, page and app preferences and the net worth choices are refused. A retirement plan target is a typed yearly figure, budget lines that continue or stop (ids from list_budget_entries, spending lines only), or none; the accounts it leaves out take ids from list_accounts. An invoice's workLogEntryIds take ids from list_work_log, or the refs of work_log adds sent in this call or earlier in the batch. The user can save such a draft only with those entries. If an entry was refused, the draft naming it is refused too (references_staged_add): send both again. Staged text is the user's data and is never returned. Refused rows come back in changeErrors as ref, code and field. Changes can join accounts and balances staged with stage_import: pass its batchId here, so the user reviews everything once. The accountId of a savings_goal, debt_payoff_goal or tax_record, the linkAccountId of a budget_entry, the linkedAccountId of an account, and excludedAccountIds, can then be the ref of an account staged in that batch before this call. A balance cannot: send the balances of a new account with stage_import. Send large sets in chunks: pass the batchId from the first call on later calls, with a new idempotencyKey for each call. Send more: true on every call but the last. Up to 5,000 changes per batch, of any kind, 3 open batches and 30 staging calls an hour. Accounts and balances in the batch count towards the 5,000. Of those 5,000 changes, at most 100 can be account edits and deletes. The account type changes and deletes in one batch can cover at most 12,000 months of balance history between them, each account counted once. Other account edits do not count.",
  input: {
    batchId: batchIdSchema
      .optional()
      .describe(
        "Append to this open batch (from an earlier call to either staging tool); omit to start a new one",
      ),
    idempotencyKey: z
      .string()
      .regex(/^[A-Za-z0-9_.:-]{8,128}$/, "must be 8-128 of A-Z a-z 0-9 _ . : -")
      .describe("A new random key per chunk; resend the same key only to retry that chunk"),
    more: moreSchema,
    defaults: z
      .partialRecord(z.enum(MCP_CHANGE_KINDS), z.record(z.string(), sharedValue))
      .optional()
      .describe(
        'Fields every add of a kind in this call shares, by kind, so a large load need not repeat them, such as {"work_log": {"hourlyRate": 45}}. Text, numbers, true, false or null only, never a list. A change\'s own fields win. They reach every add of the kind, so give an income or linked budget line its own isEssential where it differs. Edits and deletes ignore them',
      ),
    changes: z
      .array(
        z
          .object({
            ref: importRef.describe("Your own short id for this change, such as c1"),
            kind: z.enum(MCP_CHANGE_KINDS).describe("The kind of record"),
            action: z.enum(MCP_CHANGE_ACTIONS),
            id: recordId
              .optional()
              .describe(
                "Required for edit and delete: the record's id from a list tool; leave out for an add and for invoicing_settings",
              ),
            version: recordVersion
              .nullable()
              .optional()
              .describe(
                "Required for edit and delete: the record's version from the same read call, or null for settings or a plan the read says are not saved yet; leave out for an add",
              ),
            fields: z
              .record(z.string(), z.unknown())
              .optional()
              .describe(
                "Add and edit: the record's fields, as the kind's form takes them, amounts in the user's own currency. work_log: date as YYYY-MM-DD, description, hoursWorked, hourlyRate, clientName, notes. tax_record: type (income or expense), source, category id, name, amount (for personal_pension, before the provider's top-up), date, frequency, endDate, accountId (from list_accounts), notes. budget_entry: name, category, amount, frequency, isIncome, isEssential (true for needs such as bills and food, false for wants and savings; an add of spending must say which), ownership, sharePercent, linkKind (take_home, housing, savings or debt; null ends the link, with the amount the line then has), linkAccountId (with savings or debt only, from list_accounts), startMonth and endMonth as YYYY-MM (the first and last month it counts; null clears one), amountChanges (the whole list of {month, amount} it changes to later; an empty list clears it), dueMonths (the months a yearly entry is paid in, 1 to 12), oneOff (true for one that happens once: frequency annual, the whole amount, startMonth to set aside from and endMonth when it is due), paymentDay (1 to 31, the day a cost leaves the account), notes. invoice: workLogEntryIds, invoiceNumber (only one it was already sent with), clientName, clientEmail, clientAddress, issueDate, dueDate, vatRatePct, notes; or, on a saved invoice with no other field, status (issued or paid) and, with paid, paidDate as YYYY-MM-DD from the issue date to today, and addToSelfAssessment (true) with paid, or alone once paid. invoicing_settings: defaultHourlyRate, businessName, businessEmail, businessAddress, vatNumber (null clears one; the user confirms a warning before these are saved; send them with no other setting), invoicePrefix, nextInvoiceSequence, defaultPaymentTermsDays. account (edit): name (only when the user asks to rename it), type, accountSubtype, childMoney (true on a savings or investment account that is a child's money; always true for junior_isa), interestRate, monthlyContribution, creditLimit, promoZeroPercentUntil, studentLoanPlan, ownership, sharePercent, termMonths, fixedRateEndDate, repaymentType, ratePeriods (mortgages: the whole list of {startDate, endDate, ratePct} it charged between dates, no two sharing a day; an empty list clears it), linkedAccountId (mortgages: the property it is on, from list_accounts, or null), heldBefore (false when its money or debt was new when it was added, so net worth moved by it), or closed with no other field (true closes it, false opens one from closedAccounts again with nothing in it). balance: accountId (from list_accounts), month as YYYY-MM and value, as stored (a debt is negative); an edit takes value only. check_in: month as YYYY-MM, this month only. savings_goal: accountId (a savings or investment account), label (what the goal is for, up to 120 characters; only change a saved one when the user asks), targetAmount, targetDate; an edit leaves out accountId. pay_hours_entry: periodStart and periodEnd as YYYY-MM-DD, hours worked in that stretch (up to 2 decimal places); an edit sends any of them. debt_payoff_goal: accountId (a card, loan or mortgage, from get_debt_overview or list_accounts) and targetDate as the first day of the month, YYYY-MM-01; an edit sends targetDate only. business_cost: name, paidTo, amount (left out only with frequency as-you-go), original ({amount, currency, rate}, the price in another currency: currency as a three-letter code such as USD, rate as how much of it one unit of the user's own currency buys, or null when the user gave what their bank charged), frequency (monthly, yearly, once or as-you-go), status (active, planned or ended; active when left out), dueDate as YYYY-MM-DD, sharePercent (the business's share, 1 to 99; leave out when all of it is), notes. business_payment: costId (from list_business, or a ref), name, paidTo, amount, original (as for a cost), paidOn as YYYY-MM-DD, paidBy (business, or owner when the user paid with their own money; an add must say which, so ask when it is unclear), sharePercent, repaidOn (only with paidBy owner), notes. In both, amount is in the user's own currency, and with a rate it must be original.amount divided by rate, to the penny. An edit of amount on a record with an original sends original too, or null to clear it. retirement_plan: retirementAge, planToAge, target ({kind: \"typed\", yearlyAmount}, {kind: \"budget\", lineSettings: [{budgetEntryId, status: continues or stops}]}, or null; a line left out continues, and one whose endMonth is in or before the year of retirement always stops; a line get_profile_and_plan shows as changes may be sent back only unchanged, as status {kind: \"changes\", monthlyAmount} with the same amount), statePensionAge, statePensionAnnualForecastGbp, statePensionQualifyingYears, growthRates ({lower, middle, higher} as decimals), inflationRate as a decimal, excludedAccountIds (the whole list of accounts left out; only savings, investment, pension and other accounts, never current accounts, property or debts), spendingSteps (the whole list, up to 3, of {fromAge, yearlyAmount}: yearly spending after tax in today's money, replacing the target from that age, each age later than the one before, after retirementAge and before planToAge), finalSalaryPensions (the whole list, up to 3, of {fromAge from 50 to 75, yearlyAmount before tax in today's money, risesWithPrices, paidFromSalary, true for one at most}: final salary or career average pensions, taken from a statement, never worked out from a pot); an empty list clears either. profile_finance: birthYear, employmentType (employed, self-employed or other), annualSalary, payFrequency (monthly, four-weekly, fortnightly or weekly), paidTwiceAMonth (true for pay twice a month, 24 pay days a year, with payFrequency monthly; false to end it; payFrequency monthly with a payDayAmount and no paidTwiceAMonth counts 12 pay days, so send true again to keep 24), payBasis (salary or hourly; hourly needs hourlyRate and usualHoursAWeek, and the salary is then worked out from them, so send no annualSalary with it), hourlyRate, usualHoursAWeek (0 to 168), payDayAmount (pay for one pay day before tax, pension contributions and salary sacrifice are taken off; not with hourly; the salary is then worked out from it, payFrequency and paidTwiceAMonth, so send no annualSalary with it), monthlyTakeHome, secondIncomeMonthly, hasRentalIncome, rentalIncomeMonthly (only with rental income), pensionPercent, pensionEmployerPercent, isSalarySacrifice, isSalarySacrificeEmployerNi (only with salary sacrifice), taxRegion (ENGLAND, WALES, SCOTLAND or NORTHERN_IRELAND), studentLoanPlans (a list of PLAN_1, PLAN_2, PLAN_4, PLAN_5, POSTGRAD; empty for none), housingStatus (renting, mortgage, own_outright or living_with_family; a new answer needs monthlyHousingCost in the same change, own_outright takes 0 or null), monthlyHousingCost, hasMortgage (true when housingStatus is mortgage), propertyOwnershipShare (1 to 100), monthlyOtherOutgoings, taxPotAccountId (the current or savings account the user keeps for their Self Assessment bill, from list_accounts, or null), taxPotPaymentsOnAccount (true when the tax pot covers payments on account too), breathingRoomTargetMonths (how many months of essentials the user wants their savings to cover, 1 to 120, or null; only a number the user gave you), goalOrder (the whole list, up to 30, of {kind: goal or debt, id}: a goal with an amount, from list_savings_goals, or a card or loan, by its account id from get_debt_overview, in the order the user gave you; null clears it; never suggest or work out an order; it needs Flump Plus), payPaidFrom (YYYY-MM, the month a new amount of pay in this edit was first paid, this month or earlier; left out, it counts from the month the user saves it; refused when pay does not change; Flump tells the user, not you, when the pay before began later); amounts are pounds a month and never negative; a salary sent without monthlyTakeHome clears the saved take-home figure, as in Settings. Leave out for a delete",
              ),
          })
          .superRefine(requireTargetForEditAndDelete),
      )
      .min(1)
      .max(MAX_IMPORT_ROWS),
  },
  result: importBatchResult,
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  async handler(input, ctx) {
    const imports = requireImports(ctx);
    // Copy listed keys only, so nothing unexpected reaches the backend.
    const changes = withSharedFields(input.changes, input.defaults);
    refuseKindsNotShared(changes, ctx);
    refuseHiddenLinks(changes, ctx);
    refuseHiddenKinds(changes, ctx.isToolAvailable);
    refuseUnsaidEssential(changes);
    refuseHiddenCategory(changes);
    const payload: McpStageChangesInput = {
      ...(input.batchId && { batchId: input.batchId }),
      idempotencyKey: input.idempotencyKey,
      ...(input.more !== undefined && { more: input.more }),
      changes: changes.map((c) => ({
        ref: c.ref,
        kind: c.kind,
        action: c.action,
        ...(c.id !== undefined && { id: c.id }),
        ...(c.version !== undefined && { version: c.version }),
        ...(c.fields !== undefined && { fields: { ...c.fields } }),
      })),
    };
    const batch = await imports.stageChanges(ctx.token, payload);
    return {
      result: toBatchResult(batch),
      provenance: { batch: "import_batches" },
      notice: MCP_NOTICE,
    };
  },
});

import {
  ACCOUNT_SUBTYPES,
  ACCOUNT_SUBTYPES_BY_TYPE,
  ACCOUNT_TYPES,
  CREDIT_LIMIT_ACCOUNT_TYPES,
  MAX_GOALS_PER_USER,
  MORTGAGE_REPAYMENT_TYPES,
  PROMO_RATE_ACCOUNT_TYPES,
  RatePeriods,
} from "@flump/api-contract";
import type { MortgageRepaymentType } from "@flump/api-contract";
import {
  canAccountBeJoint,
  categorizeAccountType,
  DEFAULT_JOINT_SHARE_PERCENT,
  JUNIOR_ISA_SUBTYPE,
  takesChildMoney,
} from "@flump/finance-engine";
import type { AccountOwnership } from "@flump/finance-engine";
import { DEFAULT_CURRENCY } from "@flump/format";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { IsNull } from "typeorm";
import type { EntityManager, InsertResult, Repository } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { withChangeRefusal } from "../../changes/change-handler";
import { parseRows } from "../../common/parse-rows";
import { lockPersonCurrency } from "../../common/person-currency";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { HouseholdSharedAccount } from "../../entities/household-shared-account.entity";
import { Transaction } from "../../entities/transaction.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { isAreaOnIn } from "../../features/feature-reads";
import { londonDate } from "../snapshots/london-date";
import { debtBecomesAsset, resignHistoryForType, storedBalance } from "../snapshots/stored-balance";
import { lockUserGoals } from "./goal-writes";
import { MORTGAGE_AREA } from "./mortgage-area";
import { writeStudentLoanPlanToProfile } from "./student-loan-plan-profile";

/**
 * The account rules and writes. AccountIntakeService wraps each write as its routes always ran it;
 * a change-set commit calls the `*In(em)` forms inside its one transaction, so a change saved from
 * a change set obeys exactly the rules of the form.
 */

type AccountType = (typeof ACCOUNT_TYPES)[number];
type AccountSubtype = (typeof ACCOUNT_SUBTYPES)[number];

const STUDENT_LOAN_PLANS = ["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"] as const;

export interface CreateAccountDto {
  name: string;
  type: AccountType | string;
  accountSubtype?: AccountSubtype | string | null;
  /** Saving and Investment accounts only: a child's money. Always true for a Junior ISA. */
  childMoney?: boolean;
  /** Already had, or owed, before it was added. A new account left without an answer had. */
  heldBefore?: boolean;
  balance: number;
  /** null or "" means "not provided" (create defaults it, update keeps it). */
  currency?: string | null;
  interestRate?: number | null;
  monthlyContribution?: number | null;
  creditLimit?: number | null;
  promoZeroPercentUntil?: string | null;
  /** Mortgage term in months (1..600). Meaningful for Mortgage accounts; null otherwise. */
  termMonths?: number | null;
  /** End of the fixed-rate period, ISO date (YYYY-MM-DD). Meaningful for Mortgage accounts. */
  fixedRateEndDate?: string | null;
  /**
   * Mortgage accounts only: the rates it charged between dates. The whole list replaces the saved
   * one; an empty list or null clears it.
   */
  ratePeriods?: ReadonlyArray<{ startDate: string; endDate: string; ratePct: number }> | null;
  /** Student Loan accounts only. */
  studentLoanPlan?: (typeof STUDENT_LOAN_PLANS)[number] | null;
  ownership?: AccountOwnership;
  sharePercent?: number | null;
  /** Mortgage accounts only: the caller's own Property account the mortgage is on. */
  linkedAccountId?: string | null;
  /** Mortgage accounts only. */
  repaymentType?: MortgageRepaymentType | null;
  isCurrent?: boolean;
  connectionId?: string | null;
  externalAccountId?: string | null;
}

export interface UpdateAccountDto extends Partial<CreateAccountDto> {
  /** True closes the account and keeps its history; false opens a closed one again. */
  closed?: boolean;
}

const MIN_TERM_MONTHS = 1;
const MAX_TERM_MONTHS = 600;

function validateTermMonths(value: unknown): number | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < MIN_TERM_MONTHS ||
    value > MAX_TERM_MONTHS
  ) {
    throw new BadRequestException(
      `termMonths must be an integer between ${MIN_TERM_MONTHS} and ${MAX_TERM_MONTHS}, or null`,
    );
  }
  return value;
}

type StoredRatePeriods = Account["ratePeriods"];

/**
 * A mortgage's rate periods, checked by the contract's one rule (`RatePeriods`: real dates, start
 * on or before end, a rate from 0 to 100, no two sharing a day). Stored earliest first; an empty
 * list is stored as null, so "none set" has one form.
 */
function validateRatePeriods(value: unknown): StoredRatePeriods | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  const parsed = RatePeriods.safeParse(value);
  if (!parsed.success) {
    throw new BadRequestException(
      `ratePeriods: ${parsed.error.issues[0]?.message ?? "not a valid list of rate periods"}`,
    );
  }
  if (parsed.data.length === 0) {
    return null;
  }
  return [...parsed.data]
    .sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
    .map(({ startDate, endDate, ratePct }) => ({ startDate, endDate, ratePct }));
}

function validateIsoDate(value: unknown, fieldName: string): string | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  // No regex on user input: a 10-character string that survives the UTC round trip unchanged is
  // exactly a real YYYY-MM-DD date (toISOString always writes that form for years 0000-9999).
  if (typeof value === "string" && value.length === 10) {
    const midnight = `${value}T00:00:00.000Z`;
    const parsed = new Date(midnight);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString() === midnight &&
      parsed.getUTCFullYear() >= 1
    ) {
      return value;
    }
  }
  throw new BadRequestException(`${fieldName} must be an ISO date (YYYY-MM-DD) or null`);
}

function validateAccountSubtype(value: unknown): AccountSubtype | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  const match = typeof value === "string" ? ACCOUNT_SUBTYPES.find((t) => t === value) : undefined;
  if (match !== undefined) {
    return match;
  }
  throw new BadRequestException(
    `accountSubtype must be one of ${ACCOUNT_SUBTYPES.join(", ")}, or null`,
  );
}

/** True when `type` takes the subtype (`ACCOUNT_SUBTYPES_BY_TYPE`). */
export function subtypeAppliesTo(type: string | undefined, subtype: string): boolean {
  const accountType = ACCOUNT_TYPES.find((t) => t === type);
  const allowed = accountType ? ACCOUNT_SUBTYPES_BY_TYPE[accountType] : undefined;
  return Boolean(allowed && (allowed as ReadonlyArray<string>).includes(subtype));
}

/** Only a savings or investment account can be marked as a child's money (the engine's rule). */
function mayBeChildMoney(type: string | undefined): boolean {
  return takesChildMoney(categorizeAccountType(type));
}

function validateFlag(value: unknown, field: string): boolean | undefined {
  if (value === undefined || typeof value === "boolean") {
    return value;
  }
  throw new BadRequestException(`${field} must be true or false`);
}

/** A Junior ISA is always a child's money, so a request that says otherwise is refused. */
function assertJuniorIsaIsChilds(subtype: string | null | undefined, sent: boolean | undefined) {
  if (subtype === JUNIOR_ISA_SUBTYPE && sent === false) {
    throw new BadRequestException("A Junior ISA is a child's money, so childMoney must be true");
  }
}

/** A card's limit, or a current account's arranged overdraft limit. */
function takesCreditLimit(type: string | undefined): boolean {
  return Boolean(type && (CREDIT_LIMIT_ACCOUNT_TYPES as ReadonlyArray<string>).includes(type));
}

/** The 0% end date: cards only, never a current account. */
export function takesPromoDate(type: string | undefined): boolean {
  return Boolean(type && (PROMO_RATE_ACCOUNT_TYPES as ReadonlyArray<string>).includes(type));
}

/** The link to a property and the repayment type apply to Mortgage accounts only. */
function takesMortgageFields(type: string | undefined): boolean {
  return type === "Mortgage";
}

/**
 * A subtype, credit limit or 0% end date is only accepted on the account types it applies to:
 * a value sent for any other type is refused with 400 rather than stored and ignored. Null (not
 * set) is accepted on every type.
 */
function assertTypeScopedFields(type: string | undefined, fields: Partial<Account>): void {
  const subtype = fields.accountSubtype;
  if (typeof subtype === "string" && !subtypeAppliesTo(type, subtype)) {
    throw new BadRequestException(`accountSubtype ${subtype} does not apply to a ${type} account`);
  }
  if (fields.childMoney === true && !mayBeChildMoney(type)) {
    throw new BadRequestException("childMoney applies to Saving and Investment accounts only");
  }
  if (!takesCreditLimit(type) && fields.creditLimit !== undefined && fields.creditLimit !== null) {
    throw new BadRequestException("creditLimit applies to Credit Card and Current accounts only");
  }
  if (
    !takesPromoDate(type) &&
    fields.promoZeroPercentUntil !== undefined &&
    fields.promoZeroPercentUntil !== null
  ) {
    throw new BadRequestException("promoZeroPercentUntil applies to Credit Card accounts only");
  }
  if (!takesMortgageFields(type)) {
    if (fields.linkedAccountId !== undefined && fields.linkedAccountId !== null) {
      throw new BadRequestException("linkedAccountId applies to Mortgage accounts only");
    }
    if (fields.repaymentType !== undefined && fields.repaymentType !== null) {
      throw new BadRequestException("repaymentType applies to Mortgage accounts only");
    }
    if (fields.ratePeriods !== undefined && fields.ratePeriods !== null) {
      throw new BadRequestException("ratePeriods applies to Mortgage accounts only");
    }
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateLinkedAccountId(value: unknown): string | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  if (typeof value === "string" && UUID_PATTERN.test(value)) {
    return value.toLowerCase();
  }
  throw new BadRequestException("linkedAccountId must be an account id, or null");
}

function validateRepaymentType(value: unknown): MortgageRepaymentType | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  const match =
    typeof value === "string" ? MORTGAGE_REPAYMENT_TYPES.find((t) => t === value) : undefined;
  if (match !== undefined) {
    return match;
  }
  throw new BadRequestException(
    `repaymentType must be one of ${MORTGAGE_REPAYMENT_TYPES.join(", ")}, or null`,
  );
}

/**
 * A mortgage may only be linked to one of the caller's own Property accounts, and never to
 * itself. Checked inside the write's transaction; another user's id is the same 400 as an unknown
 * one, so it reveals nothing.
 */
export async function assertLinkTarget(
  accounts: Repository<Account>,
  userId: string,
  linkedAccountId: string | null | undefined,
  selfId?: string,
): Promise<void> {
  if (linkedAccountId === undefined || linkedAccountId === null) {
    return;
  }
  const target =
    linkedAccountId === selfId
      ? null
      : // FOR SHARE: a concurrent type change of the target waits for this write, so a mortgage
        // is never left linked to an account that stopped being a property meanwhile.
        await accounts.findOne({
          where: { id: linkedAccountId, userId },
          lock: { mode: "pessimistic_read" },
        });
  if (target?.type !== "Property" || target.closedOn) {
    throw new BadRequestException("linkedAccountId must be one of your Property accounts");
  }
}

function validateCreditLimit(value: unknown): number | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 9_999_999_999.99
  ) {
    throw new BadRequestException(
      "creditLimit must be a non-negative finite number below 10 billion, or null",
    );
  }
  // The column is numeric(12,2): rounding here keeps a value just under the bound from rounding
  // up past it in Postgres.
  return Math.round(value * 100) / 100;
}

/**
 * `accounts.type` is a varchar, so the database accepts any string. The contract checks it too,
 * but the contract can be switched to shadow or off, so the service re-checks it here.
 */
function validateAccountType(value: unknown): AccountType | undefined {
  if (value === undefined) {
    return undefined;
  }
  const match = typeof value === "string" ? ACCOUNT_TYPES.find((t) => t === value) : undefined;
  if (match !== undefined) {
    return match;
  }
  throw new BadRequestException(`type must be one of ${ACCOUNT_TYPES.join(", ")}`);
}

const nullableNumber = (value: number | string | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

/**
 * The one wire shape of an account (E21 `AccountDto`): every key present, decimals as numbers,
 * `isCurrent` a boolean. Create, update, check-in and the reads all return it, so a client sees
 * the same object whichever route produced it.
 */
export function toAccountResponse(account: Account): Account {
  return {
    id: account.id,
    userId: account.userId,
    name: account.name,
    type: account.type,
    accountSubtype: account.accountSubtype ?? null,
    childMoney: account.childMoney === true,
    heldBefore: account.heldBefore === true,
    balance: Number(account.balance),
    interestRate: nullableNumber(account.interestRate),
    monthlyContribution: nullableNumber(account.monthlyContribution),
    creditLimit: nullableNumber(account.creditLimit),
    promoZeroPercentUntil: account.promoZeroPercentUntil ?? null,
    termMonths: account.termMonths ?? null,
    fixedRateEndDate: account.fixedRateEndDate ?? null,
    ratePeriods: account.ratePeriods ?? null,
    isCurrent: account.isCurrent !== false,
    closedOn: account.closedOn ?? null,
    currency: account.currency,
    studentLoanPlan: account.studentLoanPlan ?? null,
    ownership: account.ownership === "joint" ? "joint" : "sole",
    sharePercent: nullableNumber(account.sharePercent),
    linkedAccountId: account.linkedAccountId ?? null,
    repaymentType: account.repaymentType ?? null,
    connectionId: account.connectionId ?? null,
    externalAccountId: account.externalAccountId ?? null,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

function validateStudentLoanPlan(value: unknown): string | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  if (typeof value === "string" && (STUDENT_LOAN_PLANS as ReadonlyArray<string>).includes(value)) {
    return value;
  }
  throw new BadRequestException(
    `studentLoanPlan must be one of ${STUDENT_LOAN_PLANS.join(", ")}, or null`,
  );
}

const ACCOUNT_OWNERSHIPS = ["sole", "joint"] as const;

function validateOwnership(value: unknown): AccountOwnership | undefined {
  if (value === undefined) {
    return undefined;
  }
  const match = typeof value === "string" ? ACCOUNT_OWNERSHIPS.find((t) => t === value) : undefined;
  if (match !== undefined) {
    return match;
  }
  throw new BadRequestException(`ownership must be one of ${ACCOUNT_OWNERSHIPS.join(", ")}`);
}

function validateSharePercent(value: unknown): number | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 99) {
    return value;
  }
  throw new BadRequestException("sharePercent must be an integer between 1 and 99, or null");
}

/** A balance must be a finite number below 10 billion in magnitude (numeric(12,2) column). */
export function validateBalance(value: unknown): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) >= 1e10) {
    throw new BadRequestException("balance must be a finite number below 10 billion");
  }
  return value;
}

export interface DeleteAccountResponse {
  success: boolean;
}

export interface AccountDeleteRepositories {
  accounts: Repository<Account>;
  details: Repository<AccountDetail>;
  /** Absent only for test doubles without a manager; the foreign key cascades in a database. */
  transactions?: Repository<Transaction>;
}

export async function deleteOwnedAccount(
  repos: AccountDeleteRepositories,
  userId: string,
  id: string,
): Promise<DeleteAccountResponse> {
  const account = await repos.accounts.findOne({ where: { id, userId } });
  if (!account) {
    throw new NotFoundException("Account not found");
  }
  await repos.transactions?.delete({ accountId: id });
  await repos.details.delete({ accountId: id });
  await repos.accounts.remove(account);
  return { success: true };
}

/**
 * Allow-list of client-writable account fields. `id`, `userId` and
 * `connectionId` are never copied from a request body.
 */
function pickAccountFields(
  body: CreateAccountDto | UpdateAccountDto,
  isCreate = false,
): Partial<Account> {
  // The repayment plan only applies to Student Loans. Any other type stores null: an update
  // that sets a different type clears it, and a create ignores a supplied plan.
  const validatedPlan = validateStudentLoanPlan(body.studentLoanPlan);
  let studentLoanPlan = validatedPlan;
  if (body.type !== undefined && body.type !== "Student Loan") {
    studentLoanPlan = isCreate && validatedPlan === undefined ? undefined : null;
  }
  const ownership = validateOwnership(body.ownership);
  const sharePercent = validateSharePercent(body.sharePercent);
  const fields = {
    name: body.name,
    type: validateAccountType(body.type),
    accountSubtype: validateAccountSubtype(body.accountSubtype),
    childMoney: validateFlag(body.childMoney, "childMoney"),
    heldBefore: validateFlag(body.heldBefore, "heldBefore"),
    balance: validateBalance(body.balance),
    currency: body.currency,
    interestRate: body.interestRate,
    monthlyContribution: body.monthlyContribution,
    creditLimit: validateCreditLimit(body.creditLimit),
    promoZeroPercentUntil: validateIsoDate(body.promoZeroPercentUntil, "promoZeroPercentUntil"),
    termMonths: validateTermMonths(body.termMonths),
    fixedRateEndDate: validateIsoDate(body.fixedRateEndDate, "fixedRateEndDate"),
    ratePeriods: validateRatePeriods(body.ratePeriods),
    studentLoanPlan,
    ownership,
    sharePercent,
    linkedAccountId: validateLinkedAccountId(body.linkedAccountId),
    repaymentType: validateRepaymentType(body.repaymentType),
    isCurrent: body.isCurrent,
    externalAccountId: body.externalAccountId,
  };
  // currency is NOT NULL: null or "" means "not provided" (create defaults it, update keeps it).
  return Object.fromEntries(
    Object.entries(fields).filter(
      ([key, value]) =>
        value !== undefined && !(key === "currency" && (value === null || value === "")),
    ),
  ) as Partial<Account>;
}

/**
 * One currency per person and no conversion, so an account in another one is refused: its balance
 * would be added to the rest as if it were in theirs.
 */
function assertOneCurrency(sent: string | null | undefined, allowed: ReadonlyArray<string>): void {
  if (sent && !allowed.includes(sent)) {
    throw new BadRequestException(`currency must be ${allowed.at(-1)}, the currency you use`);
  }
}

/**
 * The person's currency for an account write in `accounts`' transaction. Test doubles without a
 * TypeORM manager have no profile to read, so they take the default.
 */
export async function accountCurrency(
  accounts: Repository<Account>,
  userId: string,
): Promise<string> {
  return typeof accounts.manager?.getRepository === "function"
    ? lockPersonCurrency(accounts.manager.getRepository(UserProfile), userId)
    : DEFAULT_CURRENCY;
}

/**
 * Refuses to add a mortgage (a new account, or one turned into it) while the Mortgage area is off
 * for the person. Every way a person or an AI agent adds or retypes an account goes through
 * `newAccountFields` or `updateAccountWith`, so it is asked here once. A mortgage already saved can
 * still be changed. Bank sync writes its own rows and is left out on purpose: it is closed in
 * production, and hiding an account the bank reports would be worse than showing it.
 * Test doubles without a TypeORM manager have no flags to read, so they skip it.
 */
async function assertMayAddMortgage(accounts: Repository<Account>, userId: string): Promise<void> {
  if (
    typeof accounts.manager?.query === "function" &&
    !(await isAreaOnIn(accounts.manager, MORTGAGE_AREA, "mortgage", userId))
  ) {
    throw featureDisabledException();
  }
}

export function checkNewAccount(
  body: CreateAccountDto,
): Partial<Account> & { ownership: AccountOwnership } {
  const fields = pickAccountFields(body, true);
  assertTypeScopedFields(fields.type, fields);
  assertJuniorIsaIsChilds(fields.accountSubtype, fields.childMoney);
  const ownership: AccountOwnership = fields.ownership ?? "sole";
  if (
    ownership === "joint" &&
    !canAccountBeJoint({
      name: fields.name,
      type: fields.type,
      accountSubtype: fields.accountSubtype,
    })
  ) {
    throw new BadRequestException("ISAs and pensions cannot be held jointly");
  }
  return { ...fields, ownership };
}

/**
 * The fields a new account is stored with, before its owner and any bank connection are added:
 * the form's field checks, the sign rule (BE-05, audit H6), the joint check, the ownership and
 * share defaults and the person's own `currency` (one per person). `createAccount` and the import commit (AI-9) both
 * build new accounts here, so the two create paths follow the same rules.
 */
export async function newAccountFields(
  accounts: Repository<Account>,
  userId: string,
  body: CreateAccountDto,
  currency: string,
): Promise<Partial<Account>> {
  assertOneCurrency(body.currency, [currency]);
  const fields = checkNewAccount(body);
  if (fields.type === "Mortgage") {
    await assertMayAddMortgage(accounts, userId);
  }
  if (fields.balance !== undefined) {
    fields.balance = storedBalance(fields.type, Number(fields.balance));
  }
  return {
    ...fields,
    childMoney: fields.childMoney === true || fields.accountSubtype === JUNIOR_ISA_SUBTYPE,
    heldBefore: fields.heldBefore ?? true,
    sharePercent:
      fields.ownership === "joint" ? (fields.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT) : null,
    currency,
  };
}

/**
 * Slice 6 (PP-7, L30): a Student Loan account's plan goes to the profile, the one home for it,
 * when the profile has none. Runs on the write's own transaction manager. Test doubles without
 * a TypeORM manager skip it (the rule itself is unit-tested in student-loan-plan-profile.spec).
 */
export async function writePlanToProfile(
  accounts: Repository<Account>,
  userId: string,
  account: Account,
): Promise<void> {
  if (!accounts.manager?.getRepository) {
    return;
  }
  await writeStudentLoanPlanToProfile(accounts.manager, userId, account);
}

/** Month-end snapshot for the current UK month: one row per account per month (E23 D22). */
export function upsertCurrentMonthHistory(
  details: Repository<AccountDetail>,
  userId: string,
  accountId: string,
  value: number,
  source: "manual" | "backfill" = "manual",
): Promise<InsertResult> {
  // One clock reading for year, month and date, so the row always satisfies the month CHECK.
  const asOfDate = londonDate();
  const [year = Number.NaN, month = Number.NaN] = asOfDate.split("-").map(Number);
  // A balance edit or check-in is a manual snapshot value (E30): it also sticks against sync.
  // Clearing import_batch_id hands the row back to the user: an import revert no longer owns it.
  return details.upsert(
    { accountId, userId, year, month, value, asOfDate, source, importBatchId: null },
    ["accountId", "year", "month"],
  );
}

/**
 * What a request asks of the account's open or closed state, checked against the locked row. A
 * closed account takes no change but being opened again, so its £0 and its last month stay true. A
 * bank-connected one cannot be closed: the next sync would write a balance to it.
 */
function closingOf(account: Account, body: UpdateAccountDto): "close" | "reopen" | null {
  if (body.closed !== undefined && typeof body.closed !== "boolean") {
    throw new BadRequestException("closed must be true or false");
  }
  if (account.closedOn) {
    if (body.closed !== false) {
      throw new ConflictException({
        code: "conflict",
        message: "This account is closed. Reopen it to change it.",
      });
    }
    return "reopen";
  }
  if (body.closed !== true) {
    return null;
  }
  if (Object.entries(body).some(([key, value]) => key !== "closed" && value !== undefined)) {
    throw new BadRequestException("closed must be the only change when it is true");
  }
  if (account.connectionId) {
    throw new ConflictException({
      code: "conflict",
      message: "This account is connected to a bank, so it cannot be closed here.",
    });
  }
  return "close";
}

/**
 * Closes the locked account (owner, 22 Dec 2026): £0 from today, recorded as this month's value,
 * with every earlier month as it was. Its monthly amount stops. A budget line that read it becomes
 * a plain £0 line, as nothing is paid into the account or towards it any more. It stops being
 * shared with the household too, so one opened again is private until its owner shares it again.
 */
async function closeAccountWith(
  { accounts, details }: AccountWriteRepositories,
  account: Account,
): Promise<Account> {
  account.closedOn = londonDate();
  account.balance = 0;
  if (account.monthlyContribution !== null) {
    account.monthlyContribution = 0;
  }
  const saved = await accounts.save(account);
  await upsertCurrentMonthHistory(details, account.userId, account.id, 0);
  await detachClosedAccount(accounts.manager, account.userId, account.id);
  return saved;
}

export async function detachClosedAccount(
  em: EntityManager,
  userId: string,
  accountId: string,
): Promise<void> {
  await em
    .getRepository(BudgetEntry)
    .update(
      { userId, linkAccountId: accountId },
      { linkKind: null, linkAccountId: null, amount: 0, paymentDay: null },
    );
  await em.getRepository(HouseholdSharedAccount).delete({ userId, accountId });
}

/** `updateAccount`'s work on a transaction's repositories, shared with `saveHomePair`. */
export async function updateAccountWith(
  { accounts, details }: AccountWriteRepositories,
  userId: string,
  id: string,
  body: UpdateAccountDto,
  expectedVersion?: Date,
): Promise<Account> {
  // Before the account is claimed or read: a profile write locks the profile, then its accounts,
  // and an account read before a change of country would be saved back in the old currency.
  const personal = await accountCurrency(accounts, userId);
  if (expectedVersion) {
    const claim = await claimVersion(accounts, { id, user_id: userId }, expectedVersion);
    if (claim === "missing") {
      throw new NotFoundException("Account not found");
    }
    if (claim === "stale") {
      throw preconditionFailed();
    }
  }
  // Locked, as the save writes the whole row back: a check-in or bank sync waits, not lost.
  const account = await accounts.findOne({
    where: { id, userId },
    lock: { mode: "for_no_key_update" },
  });
  if (!account) {
    throw new NotFoundException("Account not found");
  }

  const closing = closingOf(account, body);
  if (closing === "close") {
    const closed = await closeAccountWith({ accounts, details }, account);
    const stored = await accounts.findOne({ where: { id, userId } });
    return toAccountResponse(stored ?? closed);
  }
  if (closing === "reopen") {
    account.closedOn = null;
  }

  // A bank account kept in its own currency may be sent back as it is.
  assertOneCurrency(body.currency, [account.currency, personal]);
  const previousType = account.type;
  const picked = pickAccountFields(body);
  const nextType = picked.type ?? account.type;
  assertTypeScopedFields(nextType, picked);
  if (nextType === "Mortgage" && previousType !== "Mortgage") {
    await assertMayAddMortgage(accounts, userId);
  }
  const requestedSubtype =
    picked.accountSubtype !== undefined ? picked.accountSubtype : account.accountSubtype;
  // The subtype the account keeps after this change: a saved one the new type does not take
  // is cleared below, so the joint check must not lean on it (the engine never would).
  const nextSubtype =
    requestedSubtype && subtypeAppliesTo(nextType, requestedSubtype) ? requestedSubtype : null;
  assertJuniorIsaIsChilds(nextSubtype, picked.childMoney);
  // Omitted ownership and share stay as saved. A rename or type change that makes a joint
  // account an ISA or pension is refused unless the same request says sole (E34), so joint
  // ownership is never dropped without the caller asking. Checked before any field changes.
  // Only a PATCH that renames, retypes or asks for joint can trip it: an unrelated edit (a
  // balance, say) to a stored legacy joint ISA goes through and is stored as sole, which is
  // how the engine already counts it.
  const eligible = canAccountBeJoint({
    name: picked.name ?? account.name,
    type: nextType,
    accountSubtype: nextSubtype,
  });
  const nextOwnership = picked.ownership ?? account.ownership;
  const touchesJointRule =
    (picked.name !== undefined && picked.name !== account.name) ||
    (picked.type !== undefined && picked.type !== account.type) ||
    (picked.accountSubtype !== undefined && picked.accountSubtype !== account.accountSubtype) ||
    picked.ownership === "joint";
  if (!eligible && nextOwnership === "joint" && touchesJointRule) {
    throw new BadRequestException(
      "ISAs and pensions cannot be held jointly. Send ownership as sole with this change.",
    );
  }
  Object.assign(account, picked);
  // A saved subtype, limit or 0% date the new type does not take is cleared with the type
  // change, so a stale value never steers the figures (a BTL subtype on a Property, say).
  if (account.accountSubtype && !subtypeAppliesTo(account.type, account.accountSubtype)) {
    account.accountSubtype = null;
  }
  // The mark goes with a type that cannot hold a child's savings, and comes with a Junior ISA.
  account.childMoney =
    mayBeChildMoney(account.type) &&
    (account.childMoney === true || account.accountSubtype === JUNIOR_ISA_SUBTYPE);
  if (!takesCreditLimit(account.type)) {
    account.creditLimit = null;
  }
  // The 0% date is cleared only with a type change (or when the caller sends null): a Current
  // account converted from an Overdraft keeps its stored date through a rename or any other
  // edit, as OverdraftToCurrent1796930000000 promised (nothing lost).
  if (!takesPromoDate(account.type) && account.type !== previousType) {
    account.promoZeroPercentUntil = null;
  }
  if (!takesMortgageFields(account.type)) {
    account.linkedAccountId = null;
    account.repaymentType = null;
    account.ratePeriods = null;
  } else if (picked.linkedAccountId !== undefined) {
    await assertLinkTarget(accounts, userId, picked.linkedAccountId, account.id);
  }
  const effectiveOwnership: AccountOwnership = account.ownership === "joint" ? "joint" : "sole";
  if (!eligible) {
    account.ownership = "sole";
    account.sharePercent = null;
  } else if (effectiveOwnership === "joint") {
    account.ownership = "joint";
    account.sharePercent = account.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT;
  } else {
    account.ownership = "sole";
    account.sharePercent = null;
  }
  const typeChanged = account.type !== previousType;
  if (body.balance !== undefined && body.balance !== null) {
    // Same sign rule as every other write path (liabilities negative).
    account.balance = storedBalance(account.type, Number(body.balance));
  } else if (typeChanged && Number.isFinite(Number(account.balance))) {
    // A type change alone re-signs the stored balance too (BE-05, audit H6). A debt that
    // becomes an asset that cannot be overdrawn turns positive, as its history does; one that
    // becomes a current account stays overdrawn (CH-4, typeChangeFlipsSign).
    const current = Number(account.balance);
    account.balance = debtBecomesAsset(previousType, account.type)
      ? Math.abs(current)
      : storedBalance(account.type, current);
  }
  if (typeChanged) {
    // History first, while the row is still the old type (see resignHistoryForType).
    await resignHistoryForType(details, account.id, account.type, previousType);
  }
  if (typeChanged && previousType === "Property") {
    // No longer a property, so no mortgage can stay linked to it.
    await accounts.update({ linkedAccountId: account.id, userId }, { linkedAccountId: null });
  }
  const saved = await accounts.save(account);
  // Only an edit that sets the plan, or makes the account a Student Loan, is an answer about
  // the plan. Any other edit (a balance, a rename) must never bring back a plan the user has
  // since cleared on the profile (independent review).
  if (body.studentLoanPlan !== undefined || (typeChanged && saved.type === "Student Loan")) {
    await writePlanToProfile(accounts, userId, saved);
  }
  if (body.balance !== undefined && body.balance !== null) {
    await upsertCurrentMonthHistory(details, userId, account.id, Number(saved.balance));
  }
  // Decision 14 option B: a property and its mortgage may hold different shares, so a share
  // change here never moves the linked account.
  // Re-read so the response carries the version the database now holds (the ETag).
  const fresh = await accounts.findOne({ where: { id, userId } });
  return toAccountResponse(fresh ?? saved);
}

/** The repositories an account update uses. */
export interface AccountWriteRepositories {
  accounts: Repository<Account>;
  details: Repository<AccountDetail>;
}

const writeReposOf = (em: EntityManager): AccountWriteRepositories => ({
  accounts: em.getRepository(Account),
  details: em.getRepository(AccountDetail),
});

/** An update at `expected` only (claimed before the row is read), inside the caller's transaction. */
export function updateAccountIn(
  em: EntityManager,
  userId: string,
  id: string,
  body: UpdateAccountDto,
  expected: Date,
): Promise<Account> {
  return updateAccountWith(writeReposOf(em), userId, id, body, expected);
}

/** A stored name value as it is in the table: ciphertext when name encryption is on. */
const StoredText = z.object({ id: z.string(), value: z.string().nullable() });

/** One monthly value of a deleted account, as stored. */
interface DeletedAccountDetail {
  id: number;
  year: number;
  month: number;
  value: number;
  asOfDate: string;
  source: AccountDetail["source"];
  importBatchId: string | null;
  updatedAt: Date;
}

/** One goal of a deleted account, with its label as stored (ciphertext when encryption is on). */
interface DeletedAccountGoal {
  id: string;
  targetAmount: number | null;
  targetDate: string | null;
  storedLabel: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** What `deleteAccountIn` removed, as it was: enough to put the account and its history back. */
export interface DeletedAccount {
  account: Account;
  /** The account's name as stored: ciphertext when name encryption is on, never decrypted here. */
  storedName: string;
  details: Array<DeletedAccountDetail>;
  goals: Array<DeletedAccountGoal>;
  /** The budget lines that used the account (their link is ON DELETE SET NULL). */
  budgetLinks: Array<{ id: string; linkKind: string; category: string }>;
  /** The Self Assessment records that described the account (ON DELETE SET NULL). */
  taxLinks: Array<{ id: string; source: string }>;
}

const BudgetLinkRow = z.object({ id: z.string(), linkKind: z.string(), category: z.string() });
const TaxLinkRow = z.object({ id: z.string(), source: z.string() });

/**
 * Why an agent's change set may not delete an account (owner, 10 Dec 2026): a bank-connected
 * account comes from the bank, and a property with a mortgage linked to it is deleted only with
 * every mortgage named, from the home form (owner, 10 Dec 2026: "Two rows, one form").
 */
export type AccountDeleteRefusal = "bank_connected" | "has_mortgage" | "too_large_to_undo";

/**
 * The most of each thing an account delete's undo keeps (the change-set snapshot's limits): an
 * account with more is not deleted by an agent, since its undo could not put it all back.
 */
export const ACCOUNT_UNDO_LIMITS = {
  details: 6000,
  goals: 100,
  budgetLinks: 100,
  taxLinks: 1000,
} as const;

const UndoCountsRow = z.object({
  details: z.number(),
  goals: z.number(),
  budgetLinks: z.number(),
  taxLinks: z.number(),
});

/** Whether the account has more than an undo keeps of anything a delete takes with it. */
async function exceedsUndoLimits(em: EntityManager, userId: string, id: string): Promise<boolean> {
  const [counts] = parseRows(
    "accounts.undo-counts",
    UndoCountsRow,
    await em.query(
      `SELECT
         (SELECT count(*) FROM "account_details" WHERE "account_id" = $1 AND "user_id" = $2)::int AS "details",
         (SELECT count(*) FROM "account_goals" WHERE "account_id" = $1 AND "user_id" = $2)::int AS "goals",
         (SELECT count(*) FROM "budget_entries" WHERE "link_account_id" = $1 AND "user_id" = $2)::int AS "budgetLinks",
         (SELECT count(*) FROM "tax_records" WHERE "account_id" = $1 AND "user_id" = $2)::int AS "taxLinks"`,
      [id, userId],
    ),
  );
  return (
    counts !== undefined &&
    (counts.details > ACCOUNT_UNDO_LIMITS.details ||
      counts.goals > ACCOUNT_UNDO_LIMITS.goals ||
      counts.budgetLinks > ACCOUNT_UNDO_LIMITS.budgetLinks ||
      counts.taxLinks > ACCOUNT_UNDO_LIMITS.taxLinks)
  );
}

/** The refusal of an agent's delete of this account now, or null when it may go ahead. */
export async function accountDeleteRefusal(
  em: EntityManager,
  userId: string,
  account: Pick<Account, "id" | "type" | "connectionId">,
): Promise<AccountDeleteRefusal | null> {
  if (account.connectionId) {
    return "bank_connected";
  }
  if (account.type === "Property") {
    // A closed mortgage does not hold it back: it stays, and the foreign key clears its link.
    const linked = await em
      .getRepository(Account)
      .exists({ where: { userId, linkedAccountId: account.id, closedOn: IsNull() } });
    if (linked) {
      return "has_mortgage";
    }
  }
  // Checked at staging, review and commit, and again under the delete's lock, so the user hears
  // why before they save rather than only from a refused commit.
  if (await exceedsUndoLimits(em, userId, account.id)) {
    return "too_large_to_undo";
  }
  return null;
}

const DELETE_REFUSAL_MESSAGE: Record<AccountDeleteRefusal, string> = {
  bank_connected: "This account is connected to a bank and cannot be deleted here.",
  has_mortgage: "A mortgage is linked to this property. Delete the mortgage first.",
  too_large_to_undo:
    "This account has too many balances or linked records for a delete to be undone, so it cannot be deleted here.",
};

/**
 * Deletes one of the user's accounts with its history, goals and transactions, as `DELETE
 * /accounts/:id` does, and audits it, in the caller's transaction (E1 D-06, audit M2). The
 * ownership check runs first, so another user's id deletes nothing and is a 404. The foreign keys
 * cascade (AccountIdForeignKeys1794358200000); the explicit child deletes keep the order plain.
 */
export async function deleteAccountIn(
  em: EntityManager,
  userId: string,
  id: string,
): Promise<DeleteAccountResponse> {
  const result = await deleteOwnedAccount(
    {
      accounts: em.getRepository(Account),
      details: em.getRepository(AccountDetail),
      transactions: em.getRepository(Transaction),
    },
    userId,
    id,
  );
  // BE-06 (H12): recorded in the delete's transaction, so one cannot happen without the other.
  await recordAuditEvent(em, { userId, action: "account.deleted", targetId: id });
  return result;
}

/**
 * An agent change set's delete of one of the user's accounts (owner, 10 Dec 2026): at `expected`
 * only, claimed before the row is read (412 when stale, 404 when not the user's). A bank-connected
 * account, or a property with a mortgage linked to it, is refused with a 409 and nothing is
 * deleted. Otherwise everything it deletes is read as stored and handed to `prepare` (which builds what
 * the caller keeps, and throws to refuse the delete), then `deleteAccountIn` deletes it as the route does, so an undo can put the
 * account back with its full history.
 */
export async function deleteAccountForChangeIn<T>(
  em: EntityManager,
  userId: string,
  id: string,
  expected: Date,
  prepare: (deleted: DeletedAccount) => T,
): Promise<T> {
  const accounts = em.getRepository(Account);
  const claim = await claimVersion(accounts, { id, user_id: userId }, expected);
  if (claim === "missing") {
    throw new NotFoundException("Account not found");
  }
  if (claim === "stale") {
    throw preconditionFailed();
  }
  const account = await accounts.findOne({
    where: { id, userId },
    lock: { mode: "pessimistic_write" },
  });
  if (!account) {
    throw new NotFoundException("Account not found");
  }
  const refusal = await accountDeleteRefusal(em, userId, account);
  if (refusal) {
    throw withChangeRefusal(
      new ConflictException({ code: "conflict", message: DELETE_REFUSAL_MESSAGE[refusal] }),
      refusal,
    );
  }
  const [name] = parseRows(
    "accounts.stored-name",
    StoredText,
    await em.query(`SELECT "id", "name" AS "value" FROM "accounts" WHERE "id" = $1`, [id]),
  );
  const details = await em.getRepository(AccountDetail).find({
    where: { accountId: id, userId },
    order: { year: "ASC", month: "ASC" },
  });
  const goals = await em.getRepository(AccountGoal).find({
    where: { accountId: id, userId },
    order: { createdAt: "ASC", id: "ASC" },
  });
  const labels = new Map(
    parseRows(
      "account-goals.stored-labels",
      StoredText,
      await em.query(
        `SELECT "id", "label" AS "value" FROM "account_goals" WHERE "account_id" = $1 AND "user_id" = $2`,
        [id, userId],
      ),
    ).map((row) => [row.id, row.value]),
  );
  const budgetLinks = parseRows(
    "budget-entries.account-links",
    BudgetLinkRow,
    await em.query(
      `SELECT "id", "link_kind" AS "linkKind", "category" FROM "budget_entries"
        WHERE "link_account_id" = $1 AND "user_id" = $2 ORDER BY "id"`,
      [id, userId],
    ),
  );
  const taxLinks = parseRows(
    "tax-records.account-links",
    TaxLinkRow,
    await em.query(
      `SELECT "id", "source" FROM "tax_records" WHERE "account_id" = $1 AND "user_id" = $2 ORDER BY "id"`,
      [id, userId],
    ),
  );
  const deleted: DeletedAccount = {
    account,
    storedName: name?.value ?? account.name,
    details: details.map((d) => ({
      id: d.id,
      year: d.year,
      month: d.month,
      value: Number(d.value),
      asOfDate: d.asOfDate,
      source: d.source,
      importBatchId: d.importBatchId,
      updatedAt: d.updatedAt,
    })),
    goals: goals.map((g) => ({
      id: g.id,
      targetAmount: g.targetAmount === null ? null : Number(g.targetAmount),
      targetDate: g.targetDate,
      storedLabel: labels.get(g.id) ?? null,
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
    })),
    budgetLinks,
    taxLinks,
  };
  // The caller's check of what an undo would need, before anything is deleted: a delete whose
  // undo could not put the account back is refused, never made permanent.
  const prepared = prepare(deleted);
  await deleteAccountIn(em, userId, id);
  return prepared;
}

/** A deleted account to put back, as its change-set snapshot holds it (dates as ISO strings). */
export interface AccountRestore {
  account: {
    id: string;
    name: string;
    type: Account["type"];
    accountSubtype: string | null;
    /** Absent in a snapshot taken before the mark existed: not a child's money. */
    childMoney?: boolean;
    /** Absent in a snapshot taken before the question existed: its history starts when recorded. */
    heldBefore?: boolean;
    balance: number;
    interestRate: number | null;
    monthlyContribution: number | null;
    creditLimit: number | null;
    promoZeroPercentUntil: string | null;
    termMonths: number | null;
    fixedRateEndDate: string | null;
    /** Absent in a snapshot taken before rate periods existed: none to put back. */
    ratePeriods?: ReadonlyArray<{ startDate: string; endDate: string; ratePct: number }> | null;
    isCurrent: boolean;
    /** Absent in a snapshot taken before accounts could be closed: open. */
    closedOn?: string | null;
    currency: string;
    studentLoanPlan: string | null;
    ownership: "sole" | "joint";
    sharePercent: number | null;
    linkedAccountId: string | null;
    repaymentType: "repayment" | "interest-only" | null;
    createdAt: string;
  };
  details: ReadonlyArray<{
    id: number;
    year: number;
    month: number;
    value: number;
    asOfDate: string;
    source: AccountDetail["source"];
    importBatchId: string | null;
    updatedAt: string;
  }>;
  goals: ReadonlyArray<{
    id: string;
    targetAmount: number | null;
    targetDate: string | null;
    label: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  budgetLinks: ReadonlyArray<{ id: string; linkKind: string; category: string }>;
  taxLinks: ReadonlyArray<{ id: string; source: string }>;
}

/**
 * Puts a deleted account back with its id, its creation time, every monthly value (same ids, as
 * stored) and its goals, in the caller's transaction (change-set spec section 1). `kept` when an
 * account with the id exists again, the user's or not. The name and goal labels go back as they
 * were stored (ciphertext under the same row ids when name encryption is on), never re-encrypted
 * or decrypted here. Links the delete cleared come back only where they still hold: a mortgage's
 * link to one of the user's properties, and the budget lines and Self Assessment records that used
 * the account, while they are still the user's, still unlinked, and unchanged in the fields the
 * link depends on (the account's type is as it was, so the link fits as it did).
 */
export async function restoreAccountIn(
  em: EntityManager,
  userId: string,
  restore: AccountRestore,
): Promise<"restored" | "kept"> {
  const a = restore.account;
  // The currency the person uses now: they may have changed country since the delete.
  const currency = await lockPersonCurrency(em.getRepository(UserProfile), userId);
  if (await em.getRepository(Account).exists({ where: { id: a.id } })) {
    return "kept";
  }
  if (restore.goals.length > 0) {
    // The per-user goal cap holds for goals put back too (owner, 10 Dec 2026: several goals per
    // account, MAX_GOALS_PER_USER in all): goals set on other accounts since may have taken their
    // places. The account comes back whole or not at all, so it is kept. The same lock as a goal
    // create serialises this count with one. The per-account cap cannot be broken: the account
    // did not exist since, so no goal was added to it.
    await lockUserGoals(em, userId);
    const held = await em.getRepository(AccountGoal).count({ where: { userId } });
    if (held + restore.goals.length > MAX_GOALS_PER_USER) {
      return "kept";
    }
  }
  const property =
    a.linkedAccountId === null
      ? null
      : await em.getRepository(Account).findOne({
          where: { id: a.linkedAccountId, userId, type: "Property" },
          select: { id: true },
          lock: { mode: "pessimistic_read" },
        });
  // Raw SQL, so the stored name goes back exactly as it was (the name subscriber would encrypt
  // it again). The CHECK constraints still apply.
  await em.query(
    `INSERT INTO "accounts" ("id", "user_id", "name", "type", "account_subtype", "balance",
       "interest_rate", "monthly_contribution", "credit_limit", "promo_zero_percent_until",
       "term_months", "fixed_rate_end_date", "is_current", "currency", "student_loan_plan",
       "ownership", "share_percent", "linked_account_id", "repayment_type", "connection_id",
       "external_account_id", "created_at", "updated_at", "rate_periods", "child_money", "closed_on",
       "held_before")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19,
       NULL, NULL, $20, now(), $21::jsonb, $22, $23::date, $24)`,
    [
      a.id,
      userId,
      a.name,
      a.type,
      a.accountSubtype,
      a.balance,
      a.interestRate,
      a.monthlyContribution,
      a.creditLimit,
      a.promoZeroPercentUntil,
      a.termMonths,
      a.fixedRateEndDate,
      a.isCurrent,
      currency,
      a.studentLoanPlan,
      a.ownership,
      a.sharePercent,
      property?.id ?? null,
      a.repaymentType,
      a.createdAt,
      a.ratePeriods && a.ratePeriods.length > 0 ? JSON.stringify(a.ratePeriods) : null,
      a.childMoney === true,
      a.closedOn ?? null,
      a.heldBefore === true,
    ],
  );
  if (restore.details.length > 0) {
    const d = restore.details;
    // An import batch that wrote a value may be gone since (its link is ON DELETE SET NULL).
    await em.query(
      `INSERT INTO "account_details" ("id", "account_id", "user_id", "year", "month", "value",
         "as_of_date", "source", "import_batch_id", "updated_at")
       SELECT t.id, $1::uuid, $2::varchar, t.y, t.m, t.v, t.d, t.s,
              (SELECT b."id" FROM "import_batches" b WHERE b."id" = t.b AND b."user_id" = $2::varchar),
              t.u
       FROM unnest($3::int[], $4::int[], $5::int[], $6::numeric[], $7::date[], $8::varchar[],
                   $9::uuid[], $10::timestamptz[]) AS t(id, y, m, v, d, s, b, u)`,
      [
        a.id,
        userId,
        d.map((r) => r.id),
        d.map((r) => r.year),
        d.map((r) => r.month),
        d.map((r) => r.value),
        d.map((r) => r.asOfDate),
        d.map((r) => r.source),
        d.map((r) => r.importBatchId),
        d.map((r) => r.updatedAt),
      ],
    );
  }
  for (const g of restore.goals) {
    await em.query(
      `INSERT INTO "account_goals" ("id", "user_id", "account_id", "target_amount", "target_date",
         "label", "created_at", "updated_at")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [g.id, userId, a.id, g.targetAmount, g.targetDate, g.label, g.createdAt, g.updatedAt],
    );
  }
  if (restore.budgetLinks.length > 0) {
    const b = restore.budgetLinks;
    await em.query(
      `UPDATE "budget_entries" e SET "link_account_id" = $1
         FROM unnest($3::uuid[], $4::varchar[], $5::varchar[]) AS t(id, k, c)
        WHERE e."id" = t.id AND e."user_id" = $2 AND e."link_account_id" IS NULL
          AND e."link_kind" = t.k AND e."category" = t.c AND e."is_income" = false`,
      [a.id, userId, b.map((l) => l.id), b.map((l) => l.linkKind), b.map((l) => l.category)],
    );
  }
  if (restore.taxLinks.length > 0) {
    const t = restore.taxLinks;
    await em.query(
      `UPDATE "tax_records" r SET "account_id" = $1
         FROM unnest($3::uuid[], $4::varchar[]) AS t(id, s)
        WHERE r."id" = t.id AND r."user_id" = $2 AND r."account_id" IS NULL AND r."source" = t.s`,
      [a.id, userId, t.map((l) => l.id), t.map((l) => l.source)],
    );
  }
  return "restored";
}

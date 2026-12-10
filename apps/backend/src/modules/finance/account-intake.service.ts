import {
  ACCOUNT_SUBTYPES,
  ACCOUNT_SUBTYPES_BY_TYPE,
  ACCOUNT_TYPES,
  CREDIT_LIMIT_ACCOUNT_TYPES,
  MORTGAGE_REPAYMENT_TYPES,
  PROMO_RATE_ACCOUNT_TYPES,
} from "@flump/api-contract";
import type { AccountDetailsOption, MortgageRepaymentType } from "@flump/api-contract";
import {
  BUY_TO_LET_PROPERTY_LABEL,
  canAccountBeJoint,
  DEFAULT_JOINT_SHARE_PERCENT,
  HOME_ESTIMATE_LABEL,
} from "@flump/finance-engine";
import type { AccountOwnership } from "@flump/finance-engine";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import type { InsertResult } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, Page, PageRequest } from "../../contract/pagination";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { Transaction } from "../../entities/transaction.entity";
import { londonDate } from "../snapshots/london-date";
import { debtBecomesAsset, resignHistoryForType, storedBalance } from "../snapshots/stored-balance";
import { writeStudentLoanPlanToProfile } from "./student-loan-plan-profile";

type AccountType = (typeof ACCOUNT_TYPES)[number];
type AccountSubtype = (typeof ACCOUNT_SUBTYPES)[number];

const STUDENT_LOAN_PLANS = ["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"] as const;

export interface AccountWithDetails extends Account {
  details: Array<AccountDetail>;
}

export interface CreateAccountDto {
  name: string;
  type: AccountType | string;
  accountSubtype?: AccountSubtype | string | null;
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

export type UpdateAccountDto = Partial<CreateAccountDto>;

/** POST /accounts/mortgage-with-property (system audit slice 4). */
export interface CreateMortgageWithPropertyDto {
  mortgage: Omit<
    CreateAccountDto,
    "type" | "linkedAccountId" | "connectionId" | "externalAccountId"
  >;
  property: {
    name?: string;
    balance: number;
    ownership?: AccountOwnership;
    sharePercent?: number | null;
  };
}

export interface MortgageWithProperty {
  mortgage: Account;
  property: Account;
}

/** One side of POST /accounts/home-pair: a saved row's changes, or a new row (no `accountId`). */
export interface HomePairSideDto {
  accountId?: string;
  /** The row's version (its ETag value), so a change made elsewhere is not overwritten. */
  expectedUpdatedAt?: string;
  fields: Omit<UpdateAccountDto, "type" | "linkedAccountId" | "connectionId" | "externalAccountId">;
}

/** POST /accounts/home-pair (owner, 10 December 2026: "Two rows, one form"). */
export interface SaveHomePairDto {
  property?: HomePairSideDto;
  mortgage?: HomePairSideDto;
  /** The saved property's other mortgages, each already linked to it (a kind change, say). */
  otherMortgages?: Array<HomePairSideDto & { accountId: string }>;
}

export interface HomePair {
  property: Account | null;
  mortgage: Account | null;
  /** The other mortgages sent, as saved; absent when none were sent. */
  otherMortgages?: Array<Account>;
}

/** POST /accounts/home-pair/delete */
export interface DeleteHomePairDto {
  propertyId?: string;
  /** Every mortgage to delete: with a property, all of those linked to it. */
  mortgageIds?: Array<string>;
}

const DEFAULT_ACCOUNT_CURRENCY = "GBP";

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

function validateIsoDate(value: unknown, fieldName: string): string | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  // No regex on user input: a 10-character string that survives the UTC round trip unchanged is
  // exactly a real YYYY-MM-DD date (toISOString always writes that form for years 0000-9999).
  if (typeof value === "string" && value.length === 10) {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value &&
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
function subtypeAppliesTo(type: string | undefined, subtype: string): boolean {
  const accountType = ACCOUNT_TYPES.find((t) => t === type);
  const allowed = accountType ? ACCOUNT_SUBTYPES_BY_TYPE[accountType] : undefined;
  return Boolean(allowed && (allowed as ReadonlyArray<string>).includes(subtype));
}

/** A card's limit, or a current account's arranged overdraft limit. */
function takesCreditLimit(type: string | undefined): boolean {
  return Boolean(type && (CREDIT_LIMIT_ACCOUNT_TYPES as ReadonlyArray<string>).includes(type));
}

/** The 0% end date: cards only, never a current account. */
function takesPromoDate(type: string | undefined): boolean {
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
async function assertLinkTarget(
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
  if (!target || target.type !== "Property") {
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
function toAccountResponse(account: Account): Account {
  return {
    id: account.id,
    userId: account.userId,
    name: account.name,
    type: account.type,
    accountSubtype: account.accountSubtype ?? null,
    balance: Number(account.balance),
    interestRate: nullableNumber(account.interestRate),
    monthlyContribution: nullableNumber(account.monthlyContribution),
    creditLimit: nullableNumber(account.creditLimit),
    promoZeroPercentUntil: account.promoZeroPercentUntil ?? null,
    termMonths: account.termMonths ?? null,
    fixedRateEndDate: account.fixedRateEndDate ?? null,
    isCurrent: account.isCurrent !== false,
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

/** An account as the API returns it (BE-09, audit L3): without the owner or provider ids. */
export type PublicAccount<T extends Account = Account> = Omit<T, "userId" | "externalAccountId">;

export function toPublicAccount<T extends Account>(account: T): PublicAccount<T> {
  const { userId: _userId, externalAccountId: _externalAccountId, ...rest } = account;
  return rest;
}

/** GET /accounts order: oldest first, id as tiebreak (keyset pagination). */
const ACCOUNT_ORDER: KeysetOrder = {
  keys: [
    { column: '"a"."created_at"', kind: "timestamp" },
    { column: '"a"."id"', kind: "uuid" },
  ],
  direction: "ASC",
};

/** GET /account-details order: by month, id as tiebreak (keyset pagination). */
const DETAIL_ORDER: KeysetOrder = {
  keys: [
    { column: '"d"."year"', kind: "int" },
    { column: '"d"."month"', kind: "int" },
    { column: '"d"."id"', kind: "int" },
  ],
  direction: "ASC",
};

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
function validateBalance(value: unknown): number | undefined {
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

interface AccountDeleteRepositories {
  accounts: Repository<Account>;
  details: Repository<AccountDetail>;
  /** Absent only for test doubles without a manager; the foreign key cascades in a database. */
  transactions?: Repository<Transaction>;
}

async function deleteOwnedAccount(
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
    balance: validateBalance(body.balance),
    currency: body.currency,
    interestRate: body.interestRate,
    monthlyContribution: body.monthlyContribution,
    creditLimit: validateCreditLimit(body.creditLimit),
    promoZeroPercentUntil: validateIsoDate(body.promoZeroPercentUntil, "promoZeroPercentUntil"),
    termMonths: validateTermMonths(body.termMonths),
    fixedRateEndDate: validateIsoDate(body.fixedRateEndDate, "fixedRateEndDate"),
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
 * The fields a new account is stored with, before its owner and any bank connection are added:
 * the form's field checks, the sign rule (BE-05, audit H6), the joint check, the ownership and
 * share defaults and the currency default. `createAccount` and the import commit (AI-9) both
 * build new accounts here, so the two create paths follow the same rules.
 */
export function newAccountFields(body: CreateAccountDto): Partial<Account> {
  const fields = pickAccountFields(body, true);
  assertTypeScopedFields(fields.type, fields);
  if (fields.balance !== undefined) {
    fields.balance = storedBalance(fields.type, Number(fields.balance));
  }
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
  return {
    ...fields,
    ownership,
    sharePercent:
      ownership === "joint" ? (fields.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT) : null,
    // accounts.currency is NOT NULL and the DTO leaves it optional, so default it here.
    currency: fields.currency || DEFAULT_ACCOUNT_CURRENCY,
  };
}

interface IAccountIntake {
  getAccounts(userId: string): Promise<Array<AccountWithDetails>>;
  getAccount(userId: string, id: string): Promise<AccountWithDetails>;
  getAccountDetails(userId: string, accountId?: string): Promise<Array<AccountDetail>>;
  createAccount(userId: string, body: CreateAccountDto): Promise<Account>;
  updateAccount(
    userId: string,
    id: string,
    body: UpdateAccountDto,
    expectedVersion?: Date,
  ): Promise<Account>;
  createMortgageWithProperty(
    userId: string,
    body: CreateMortgageWithPropertyDto,
  ): Promise<MortgageWithProperty>;
  saveHomePair(userId: string, body: SaveHomePairDto): Promise<HomePair>;
  deleteHomePair(userId: string, body: DeleteHomePairDto): Promise<DeleteAccountResponse>;
  deleteAccount(userId: string, id: string): Promise<DeleteAccountResponse>;
}

/** The bank connections the service reads. */
type BankConnectionReads = Pick<Repository<BankConnection>, "findOne">;

@Injectable()
export class AccountIntakeService implements IAccountIntake {
  constructor(
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(AccountDetail)
    private readonly accountDetailRepository: Repository<AccountDetail>,
    @InjectRepository(BankConnection)
    private readonly bankConnectionRepository: BankConnectionReads,
  ) {}

  private pickAccountFields(
    body: CreateAccountDto | UpdateAccountDto,
    isCreate = false,
  ): Partial<Account> {
    return pickAccountFields(body, isCreate);
  }

  async getAccounts(userId: string): Promise<Array<AccountWithDetails>> {
    const accounts = await this.accountRepository.find({
      where: { userId },
      order: { createdAt: "ASC" },
    });

    const accountIds = accounts.map((a) => a.id);
    let details: Array<AccountDetail> = [];
    if (accountIds.length > 0) {
      details = await this.accountDetailRepository.find({
        where: { accountId: In(accountIds) },
        order: { year: "ASC", month: "ASC" },
      });
    }

    const detailsByAccount = details.reduce(
      (acc, d) => {
        const list = acc[d.accountId] ?? [];
        list.push(d);
        acc[d.accountId] = list;
        return acc;
      },
      {} as Record<string, Array<AccountDetail>>,
    );

    return accounts.map((acc) => ({
      ...toAccountResponse(acc),
      details: detailsByAccount[acc.id] || [],
    }));
  }

  /**
   * One page of the user's accounts (BE-09, M-API1), each with the monthly history `details` asks
   * for (system audit slice 9, DB-12): `all` every month oldest first (the default), `latest` the
   * newest recorded month only, `none` no history and no second query.
   */
  async listAccounts(
    userId: string,
    page: PageRequest,
    details: AccountDetailsOption = "all",
  ): Promise<Page<AccountWithDetails>> {
    const qb = this.accountRepository
      .createQueryBuilder("a")
      .where("a.userId = :userId", { userId });
    const { items, nextCursor } = await keysetPage(qb, ACCOUNT_ORDER, page);
    const rows = await this.historyFor(
      items.map((a) => a.id),
      details,
    );
    const byAccount = new Map<string, Array<AccountDetail>>();
    for (const d of rows) {
      byAccount.set(d.accountId, [...(byAccount.get(d.accountId) ?? []), d]);
    }
    return {
      items: items.map((a) => ({ ...toAccountResponse(a), details: byAccount.get(a.id) ?? [] })),
      nextCursor,
    };
  }

  /**
   * The history rows of the listed accounts, which are already the caller's own (the same filter
   * `all` has always used), oldest first. `latest` keeps one row per account, the newest by year
   * and month (unique per account), chosen by the database.
   */
  private async historyFor(
    accountIds: Array<string>,
    details: AccountDetailsOption,
  ): Promise<Array<AccountDetail>> {
    if (accountIds.length === 0 || details === "none") {
      return [];
    }
    if (details === "all") {
      return this.accountDetailRepository.find({
        where: { accountId: In(accountIds) },
        order: { year: "ASC", month: "ASC" },
      });
    }
    return this.accountDetailRepository
      .createQueryBuilder("d")
      .distinctOn(["d.accountId"])
      .where("d.accountId IN (:...accountIds)", { accountIds })
      .orderBy("d.accountId", "ASC")
      .addOrderBy("d.year", "DESC")
      .addOrderBy("d.month", "DESC")
      .getMany();
  }

  /**
   * One page of monthly values: every account of the user's, or one account's (404 when it is
   * not theirs). The user filter is on the account's owner (joined), never on the detail row's own
   * user id alone.
   */
  async listAccountDetails(
    userId: string,
    page: PageRequest,
    accountId?: string,
  ): Promise<Page<AccountDetail>> {
    if (accountId) {
      const account = await this.accountRepository.findOne({ where: { id: accountId, userId } });
      if (!account) {
        throw new NotFoundException("Account not found");
      }
    }
    const qb = this.accountDetailRepository
      .createQueryBuilder("d")
      .innerJoin(Account, "owner", '"owner"."id" = "d"."account_id"')
      .where('"owner"."user_id" = :userId', { userId });
    if (accountId) {
      qb.andWhere('"d"."account_id" = :accountId', { accountId });
    }
    return keysetPage(qb, DETAIL_ORDER, page);
  }

  async getAccount(userId: string, id: string): Promise<AccountWithDetails> {
    const account = await this.accountRepository.findOne({
      where: { id, userId },
    });
    if (!account) {
      throw new NotFoundException("Account not found");
    }

    const details = await this.accountDetailRepository.find({
      where: { accountId: id },
      order: { year: "ASC", month: "ASC" },
    });

    return { ...toAccountResponse(account), details };
  }

  async getAccountDetails(userId: string, accountId?: string): Promise<Array<AccountDetail>> {
    if (accountId) {
      // Verify account belongs to user
      const account = await this.accountRepository.findOne({
        where: { id: accountId, userId },
      });
      if (!account) {
        throw new NotFoundException("Account not found");
      }
      return this.accountDetailRepository.find({
        where: { accountId },
        order: { year: "ASC", month: "ASC" },
      });
    }

    const accounts = await this.accountRepository.find({
      where: { userId },
      select: { id: true },
    });
    if (accounts.length === 0) {
      return [];
    }

    const accountIds = accounts.map((a) => a.id);
    return this.accountDetailRepository.find({
      where: { accountId: In(accountIds) },
      order: { year: "ASC", month: "ASC" },
    });
  }

  async createAccount(userId: string, body: CreateAccountDto): Promise<Account> {
    // The field checks, sign rule (BE-05, audit H6) and defaults, shared with the import commit.
    const fields = newAccountFields(body);
    if (body.connectionId) {
      const connection = await this.bankConnectionRepository.findOne({
        where: { id: body.connectionId, userId },
      });
      if (!connection) {
        throw new NotFoundException("Bank connection not found");
      }
      fields.connectionId = connection.id;
    }
    const account: Account = this.accountRepository.create({ ...fields, userId });
    return this.runInTransaction(async (accounts, details) => {
      await assertLinkTarget(accounts, userId, account.linkedAccountId);
      const saved = await accounts.save(account);
      await this.writeFirstHistoryRow(details, userId, saved);
      await this.writePlanToProfile(accounts, userId, saved);
      return toAccountResponse(saved);
    });
  }

  /**
   * A mortgage and the property it is on, created and linked in one transaction (system audit
   * slice 4, replacing the browser's two calls from PR 779): a failure anywhere leaves neither.
   * The property's kind follows the mortgage's (a buy-to-let mortgage is on a rental, any other on
   * the home). It takes the mortgage's ownership and share unless the request gives its own
   * (decision 14 option B: a suggestion when the pair is first set up; either may differ after).
   * Each account gets its first history row.
   */
  async createMortgageWithProperty(
    userId: string,
    body: CreateMortgageWithPropertyDto,
  ): Promise<MortgageWithProperty> {
    const mortgageBody = body?.mortgage ?? {};
    const propertyBody = body?.property;
    if (!propertyBody || typeof propertyBody !== "object") {
      throw new BadRequestException("property is required");
    }
    const mortgageFields = newAccountFields({ ...mortgageBody, type: "Mortgage" });
    // Linking is what this call does, so a link or bank ids in the body are never taken.
    delete mortgageFields.linkedAccountId;
    delete mortgageFields.externalAccountId;
    const value = validateBalance(propertyBody.balance);
    if (value === undefined || !(value > 0)) {
      throw new BadRequestException("property.balance must be a number above 0");
    }
    const rental = mortgageFields.accountSubtype === "btl_mortgage";
    const followsMortgage = propertyBody.ownership === undefined;
    const propertyFields = newAccountFields({
      name: propertyBody.name || (rental ? BUY_TO_LET_PROPERTY_LABEL : HOME_ESTIMATE_LABEL),
      type: "Property",
      accountSubtype: rental ? "rental" : "home",
      balance: value,
      ownership: followsMortgage ? mortgageFields.ownership : propertyBody.ownership,
      sharePercent: followsMortgage ? mortgageFields.sharePercent : propertyBody.sharePercent,
    });
    return this.runInTransaction(async (accounts, details) => {
      const property = await accounts.save(accounts.create({ ...propertyFields, userId }));
      const mortgage = await accounts.save(
        accounts.create({ ...mortgageFields, linkedAccountId: property.id, userId }),
      );
      await this.writeFirstHistoryRow(details, userId, property);
      await this.writeFirstHistoryRow(details, userId, mortgage);
      return { mortgage: toAccountResponse(mortgage), property: toAccountResponse(property) };
    });
  }

  /**
   * Decision 8 option A (CH-1, L05): a new account's balance is recorded as this month's history
   * at once, so History has a point for the month it was added and today's balance equals the
   * newest record. A bank-connected account is left to the sync, which writes its own rows.
   */
  private async writeFirstHistoryRow(
    details: Repository<AccountDetail>,
    userId: string,
    account: Account,
  ): Promise<void> {
    if (account.connectionId) {
      return;
    }
    // Source `backfill`: the balance the account was added with, not a check-in answer, so the
    // monthly check-in still asks for it this month (CH-3; slice 2's rule, L70).
    await this.upsertCurrentMonthHistory(
      details,
      userId,
      account.id,
      Number(account.balance),
      "backfill",
    );
  }

  /**
   * Slice 6 (PP-7, L30): a Student Loan account's plan goes to the profile, the one home for it,
   * when the profile has none. Runs on the write's own transaction manager. Test doubles without
   * a TypeORM manager skip it (the rule itself is unit-tested in student-loan-plan-profile.spec).
   */
  private async writePlanToProfile(
    accounts: Repository<Account>,
    userId: string,
    account: Account,
  ): Promise<void> {
    if (!accounts.manager?.getRepository) {
      return;
    }
    await writeStudentLoanPlanToProfile(accounts.manager, userId, account);
  }

  /**
   * Runs `work` in one DB transaction with transaction-bound repositories. Test doubles without
   * a TypeORM manager run it directly on the injected repositories.
   */
  private runInTransaction<T>(
    work: (accounts: Repository<Account>, details: Repository<AccountDetail>) => Promise<T>,
  ): Promise<T> {
    const manager = this.accountRepository.manager;
    if (!manager?.transaction) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("Account writes need a TypeORM manager to run transactionally");
      }
      return work(this.accountRepository, this.accountDetailRepository);
    }
    return manager.transaction((em) =>
      work(em.getRepository(Account), em.getRepository(AccountDetail)),
    );
  }

  /** Month-end snapshot for the current UK month: one row per account per month (E23 D22). */
  private upsertCurrentMonthHistory(
    details: Repository<AccountDetail>,
    userId: string,
    accountId: string,
    value: number,
    source: "manual" | "backfill" = "manual",
  ): Promise<InsertResult> {
    // One clock reading for year, month and date, so the row always satisfies the month CHECK.
    const asOfDate = londonDate();
    const [year, month] = asOfDate.split("-").map(Number) as [number, number];
    // A balance edit or check-in is a manual snapshot value (E30): it also sticks against sync.
    // Clearing import_batch_id hands the row back to the user: an import revert no longer owns it.
    return details.upsert(
      { accountId, userId, year, month, value, asOfDate, source, importBatchId: null },
      ["accountId", "year", "month"],
    );
  }

  /**
   * `expectedVersion` (from If-Match) makes the update conditional: it is claimed atomically
   * first (claimVersion), so a stale version writes nothing and is a 412 (BE-09, M7).
   */
  async updateAccount(
    userId: string,
    id: string,
    body: UpdateAccountDto,
    expectedVersion?: Date,
  ): Promise<Account> {
    return this.runInTransaction((accounts, details) =>
      this.updateInTransaction(accounts, details, userId, id, body, expectedVersion),
    );
  }

  /** `updateAccount`'s work on a transaction's repositories, shared with `saveHomePair`. */
  private async updateInTransaction(
    accounts: Repository<Account>,
    details: Repository<AccountDetail>,
    userId: string,
    id: string,
    body: UpdateAccountDto,
    expectedVersion?: Date,
  ): Promise<Account> {
    if (expectedVersion) {
      const claim = await claimVersion(accounts, { id, user_id: userId }, expectedVersion);
      if (claim === "missing") {
        throw new NotFoundException("Account not found");
      }
      if (claim === "stale") {
        throw preconditionFailed();
      }
    }
    const account = await accounts.findOne({ where: { id, userId } });
    if (!account) {
      throw new NotFoundException("Account not found");
    }

    const previousType = account.type;
    const picked = this.pickAccountFields(body);
    const nextType = picked.type ?? account.type;
    assertTypeScopedFields(nextType, picked);
    const requestedSubtype =
      picked.accountSubtype !== undefined ? picked.accountSubtype : account.accountSubtype;
    // The subtype the account keeps after this change: a saved one the new type does not take
    // is cleared below, so the joint check must not lean on it (the engine never would).
    const nextSubtype =
      requestedSubtype && subtypeAppliesTo(nextType, requestedSubtype) ? requestedSubtype : null;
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
      await this.writePlanToProfile(accounts, userId, saved);
    }
    if (body.balance !== undefined && body.balance !== null) {
      await this.upsertCurrentMonthHistory(details, userId, account.id, Number(saved.balance));
    }
    // Decision 14 option B: a property and its mortgage may hold different shares, so a share
    // change here never moves the linked account.
    // Re-read so the response carries the version the database now holds (the ETag).
    const fresh = await accounts.findOne({ where: { id, userId } });
    return toAccountResponse(fresh ?? saved);
  }

  /**
   * A home and its mortgage saved together from the combined home form (owner, 10 December 2026:
   * "Two rows, one form"), in one transaction: a failure anywhere saves neither. Each side updates
   * one of the caller's own rows of that side's type (another user's id, or a row of another type,
   * is refused before anything is written), conditional on its version as `updateAccount` is, or
   * adds a new row with its first history row. When both sides are sent the mortgage ends linked
   * to the property. Ownership and share are each side's own (decision 14 option B): nothing here
   * copies one side's share to the other.
   */
  async saveHomePair(userId: string, body: SaveHomePairDto): Promise<HomePair> {
    const sides = [
      { side: body?.property, type: "Property" as const },
      { side: body?.mortgage, type: "Mortgage" as const },
    ];
    if (!sides.some(({ side }) => side)) {
      throw new BadRequestException("property or mortgage is required");
    }
    const others = body?.otherMortgages ?? [];
    if (!Array.isArray(others)) {
      throw new BadRequestException("otherMortgages must be a list");
    }
    for (const side of [...sides.map(({ side }) => side), ...others]) {
      if (side && (typeof side !== "object" || typeof side.fields !== "object" || !side.fields)) {
        throw new BadRequestException("each side needs its fields");
      }
    }
    const propertyId = body.property?.accountId;
    if (others.length > 0 && !propertyId) {
      throw new BadRequestException("otherMortgages needs the saved property they are on");
    }
    return this.runInTransaction(async (accounts, details) => {
      // Every saved row is checked first, so a refused side writes nothing on the other.
      for (const { side, type } of sides) {
        if (side?.accountId) {
          const found = await accounts.findOne({ where: { id: side.accountId, userId } });
          if (!found) {
            throw new NotFoundException("Account not found");
          }
          if (found.type !== type) {
            throw new BadRequestException(`${type.toLowerCase()}.accountId must be a ${type}`);
          }
        }
      }
      // Each other mortgage is one of the caller's own, already on this property: this route
      // never links or moves one, it only carries the form's change (a kind) to all of them.
      for (const other of others) {
        const found = await accounts.findOne({ where: { id: other.accountId, userId } });
        if (!found) {
          throw new NotFoundException("Account not found");
        }
        if (found.type !== "Mortgage" || found.linkedAccountId !== propertyId) {
          throw new BadRequestException("otherMortgages must be mortgages on this property");
        }
      }
      const property = body.property
        ? await this.saveHomeSide(accounts, details, userId, "Property", body.property)
        : null;
      const mortgage = body.mortgage
        ? await this.saveHomeSide(accounts, details, userId, "Mortgage", body.mortgage)
        : null;
      let linked = mortgage;
      if (property && mortgage && mortgage.linkedAccountId !== property.id) {
        await accounts.update({ id: mortgage.id, userId }, { linkedAccountId: property.id });
        const fresh = await accounts.findOne({ where: { id: mortgage.id, userId } });
        if (!fresh) {
          throw new NotFoundException("Account not found");
        }
        linked = toAccountResponse(fresh);
      }
      if (others.length === 0) {
        return { property, mortgage: linked };
      }
      const otherMortgages: Array<Account> = [];
      for (const other of others) {
        otherMortgages.push(await this.saveHomeSide(accounts, details, userId, "Mortgage", other));
      }
      return { property, mortgage: linked, otherMortgages };
    });
  }

  /** One side of `saveHomePair`: the saved row's changes, or a new row of the side's type. */
  private async saveHomeSide(
    accounts: Repository<Account>,
    details: Repository<AccountDetail>,
    userId: string,
    type: "Property" | "Mortgage",
    side: HomePairSideDto,
  ): Promise<Account> {
    // The type is the side's and linking is the route's job, so neither is taken from the body.
    const {
      type: _type,
      linkedAccountId: _link,
      connectionId: _connection,
      externalAccountId: _external,
      ...fields
    } = side.fields as UpdateAccountDto;
    if (side.accountId) {
      const expected =
        side.expectedUpdatedAt !== undefined ? new Date(side.expectedUpdatedAt) : undefined;
      if (expected && Number.isNaN(expected.getTime())) {
        throw preconditionFailed();
      }
      if (Object.keys(fields).length === 0) {
        // Nothing to change on this side (it is sent to be linked): its version is still claimed,
        // so the pair is never linked against a row changed elsewhere.
        if (expected) {
          const claim = await claimVersion(
            accounts,
            { id: side.accountId, user_id: userId },
            expected,
          );
          if (claim === "missing") {
            throw new NotFoundException("Account not found");
          }
          if (claim === "stale") {
            throw preconditionFailed();
          }
        }
        const found = await accounts.findOne({ where: { id: side.accountId, userId } });
        if (!found) {
          throw new NotFoundException("Account not found");
        }
        return toAccountResponse(found);
      }
      return this.updateInTransaction(accounts, details, userId, side.accountId, fields, expected);
    }
    if (typeof fields.name !== "string" || fields.name.trim() === "") {
      throw new BadRequestException("a new row needs a name");
    }
    const created = newAccountFields({
      ...fields,
      name: fields.name,
      balance: fields.balance ?? 0,
      type,
    });
    const row = await accounts.save(accounts.create({ ...created, userId }));
    await this.writeFirstHistoryRow(details, userId, row);
    return toAccountResponse(row);
  }

  /**
   * A home and its mortgages deleted together, with their history and transactions, in one
   * transaction. Every row is checked to be the caller's own, of the right type, before any is
   * deleted; another user's id deletes nothing and is a 404. A property is deleted only with every
   * mortgage linked to it named, so none is unlinked or removed without the person being told; a
   * mortgage linked since the form opened is a 409 and deletes nothing. With a property sent, a
   * named mortgage not linked to it is a 409 too, so only the property's own go. Each delete is
   * audited.
   */
  async deleteHomePair(userId: string, body: DeleteHomePairDto): Promise<DeleteAccountResponse> {
    const propertyId =
      typeof body?.propertyId === "string" && body.propertyId !== "" ? body.propertyId : undefined;
    const rawMortgageIds: unknown = body?.mortgageIds ?? [];
    if (!Array.isArray(rawMortgageIds)) {
      throw new BadRequestException("mortgageIds must be a list of ids");
    }
    const mortgageIds: Array<string> = [];
    for (const id of rawMortgageIds) {
      if (typeof id !== "string") {
        throw new BadRequestException("mortgageIds must be a list of ids");
      }
      if (id !== "" && !mortgageIds.includes(id)) {
        mortgageIds.push(id);
      }
    }
    if (!propertyId && mortgageIds.length === 0) {
      throw new BadRequestException("propertyId or mortgageIds is required");
    }
    const manager = this.accountRepository.manager;
    if (!manager?.transaction) {
      throw new Error("Account deletes need a TypeORM manager to run transactionally");
    }
    return manager.transaction(async (em) => {
      const repos = {
        accounts: em.getRepository(Account),
        details: em.getRepository(AccountDetail),
        transactions: em.getRepository(Transaction),
      };
      const targets = [
        ...(propertyId ? [{ id: propertyId, type: "Property" }] : []),
        ...mortgageIds.map((id) => ({ id, type: "Mortgage" })),
      ];
      for (const target of targets) {
        const found = await repos.accounts.findOne({ where: { id: target.id, userId } });
        if (!found) {
          throw new NotFoundException("Account not found");
        }
        if (found.type !== target.type) {
          throw new BadRequestException(`${target.id} is not a ${target.type}`);
        }
        // With a property sent, only its own mortgages go through this route.
        if (propertyId && target.type === "Mortgage" && found.linkedAccountId !== propertyId) {
          throw new ConflictException(
            "A mortgage named is not on this property. Reload and try again.",
          );
        }
      }
      if (propertyId) {
        const onProperty = await repos.accounts.find({
          where: { linkedAccountId: propertyId, userId },
        });
        if (onProperty.some((m) => !mortgageIds.includes(m.id))) {
          throw new ConflictException(
            "A mortgage on this property was not named. Reload and try again.",
          );
        }
      }
      // The mortgages first, so the property is never deleted while a row still links to it.
      for (const target of [...targets].reverse()) {
        await deleteOwnedAccount(repos, userId, target.id);
        await recordAuditEvent(em, { userId, action: "account.deleted", targetId: target.id });
      }
      return { success: true };
    });
  }

  /**
   * Deletes one of the caller's accounts with its history and transactions, in one transaction
   * (E1 D-06, audit M2). The ownership check runs first, so another user's id deletes nothing and
   * is a 404. The foreign keys cascade (AccountIdForeignKeys1794358200000); the explicit child
   * deletes keep the order plain.
   */
  async deleteAccount(userId: string, id: string): Promise<DeleteAccountResponse> {
    const manager = this.accountRepository.manager;
    if (!manager?.transaction) {
      throw new Error("Account deletes need a TypeORM manager to run transactionally");
    }
    return manager.transaction(async (em) => {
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
    });
  }
}

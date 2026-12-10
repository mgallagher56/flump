import { randomUUID } from "node:crypto";
import {
  broughtForwardRuleError,
  LEGACY_PAYE_SALARY_CATEGORY,
  taxCategoryError,
} from "@flump/api-contract";
import type { UpdateTaxRecordRequest } from "@flump/api-contract";
import { encryptReceiptData } from "@flump/banking/server";
import { categorizeAccountType, getAnnualRecordEndDate } from "@flump/finance-engine";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import type { EntityManager, Repository } from "typeorm";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { Account } from "../../entities/account.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { TAX_RECORD_ACCOUNT_FOREIGN_KEY } from "../../migrations/TaxRecordAccountLink1795550000000";
import { validateReceipt } from "../../security/receipt-validation";

/**
 * The tax record rules and writes. TaxService wraps each write as its routes always ran it; a
 * change-set commit calls the `*In(em)` forms inside its one transaction, so a change saved from
 * a change set obeys exactly the rules of the form.
 */

/**
 * Allow-list of client-writable tax record fields. `id`, `userId`,
 * `createdAt` and `updatedAt` are never copied from a request body.
 */
const TAX_RECORD_FIELDS = [
  "type",
  "source",
  "category",
  "name",
  "amount",
  "frequency",
  "date",
  "endDate",
  "notes",
  "receiptFilename",
  "receiptMimeType",
  "receiptData",
  "accountId",
] as const;

/** Finance costs brought forward are one yearly rental expense (contract rule, also held here). */
const assertBroughtForwardRules = (record: Partial<TaxRecord>): void => {
  const error = broughtForwardRuleError(record);
  if (error) {
    throw new BadRequestException(error.message);
  }
};

/**
 * A record is written only with a category its source lists (the engine's lists, through the
 * contract), so the engine never silently leaves it out. The contract refuses it too; this holds
 * with CONTRACT_MODE off or in shadow mode, and checks an update on the merged record. The 400 has
 * the contract's shape, naming only the category field. Stored rows with other categories are
 * still read and deleted as they are.
 */
const assertKnownCategory = (record: Partial<TaxRecord>): void => {
  const error = taxCategoryError(record);
  if (!error) {
    return;
  }
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues: [{ path: `body.${error.path}`, code: "custom", message: error.message }],
  });
};

export const pickTaxRecordFields = (body: Partial<TaxRecord> | undefined): Partial<TaxRecord> => {
  const picked: Partial<TaxRecord> = {};
  for (const key of TAX_RECORD_FIELDS) {
    const value = body?.[key];
    if (value !== undefined) {
      Object.assign(picked, { [key]: value });
    }
  }
  // The contract trims the category; this holds with CONTRACT_MODE off or in shadow mode, so a
  // padded id is stored as the id the engine reads.
  if (typeof picked.category === "string") {
    picked.category = picked.category.trim();
  }
  // Slice 6: the profile salary is the one salary figure, so no record may be salary. The
  // contract refuses it too; this holds with CONTRACT_MODE off or in shadow mode.
  if (picked.category === LEGACY_PAYE_SALARY_CATEGORY) {
    throw new BadRequestException("Salary is saved on your profile, not as a tax record");
  }
  assertBroughtForwardRules(picked);
  assertKnownCategory(picked);
  const mime = validateReceipt(picked);
  // Receipt metadata only changes together with the data: a bare filename or MIME type from the
  // client is ignored, so metadata can never disagree with the stored bytes.
  if (picked.receiptData === undefined) {
    delete picked.receiptFilename;
    delete picked.receiptMimeType;
  }
  if (mime) {
    picked.receiptMimeType = mime;
  } else if (picked.receiptData === null) {
    picked.receiptMimeType = null;
    picked.receiptFilename = null;
  }
  return picked;
};

const ACCOUNT_LINK_MESSAGE = "Choose one of your accounts that fits this income source";

const accountLinkRefusal = (): BadRequestException =>
  new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues: [{ path: "body.accountId", code: "custom", message: ACCOUNT_LINK_MESSAGE }],
  });

/**
 * A write that raced past `assertAccountLinks`: the linked account was deleted between the check
 * and the save, so the composite foreign key refused it. The same 400 as any refused link (never
 * a 500, and nothing about whose account it was). Any other error is thrown unchanged.
 */
export const rethrowAccountLinkError = (err: unknown): never => {
  const e: {
    code?: string;
    constraint?: string;
    driverError?: { code?: string; constraint?: string };
  } = err && typeof err === "object" ? err : {};
  const code = e.code ?? e.driverError?.code;
  const constraint = e.constraint ?? e.driverError?.constraint;
  if (code === "23503" && constraint === TAX_RECORD_ACCOUNT_FOREIGN_KEY) {
    throw accountLinkRefusal();
  }
  throw err;
};

/**
 * Whether an account can be the one a record of this source describes (slice 7). Rental income
 * and costs belong to a let property: its rental Property account, or a mortgage (the loan whose
 * interest is a finance cost). Savings interest is paid by a savings or investment account, the
 * two groups the engine's `categorizeAccountType` names (cash and stocks and shares ISAs
 * included). PAYE and self-employed records describe no account.
 */
export const accountFitsSource = (
  source: unknown,
  account: Pick<Account, "type" | "accountSubtype">,
): boolean => {
  const category = categorizeAccountType(account.type);
  if (source === "rental") {
    return (
      (category === "property" && account.accountSubtype === "rental") || category === "mortgages"
    );
  }
  if (source === "savings") {
    return category === "savings" || category === "investments";
  }
  return false;
};

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar date in YYYY-MM-DD form (rejects 2024-13-45 before Postgres 500s on it). */
export const isIsoCalendarDate = (value: string): boolean => {
  const m = ISO_DATE.exec(value);
  if (!m) {
    return false;
  }
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
};

/** 5 April closing the UK tax year that contains `date` (BE-08, audit M1). */
export const annualRecordEndDate = getAnnualRecordEndDate;

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * E23 D16 / D-7-A: an annual record belongs to the tax year containing its `date`, and its stored
 * `end_date` says so (5 April closing that year). The end date of an annual record is always
 * derived from its date; a client value is replaced, so editing the date never leaves a stale one.
 */
export const withAnnualEndDate = <T extends Partial<TaxRecord>>(record: T): T => {
  for (const field of ["date", "endDate"] as const) {
    const value = record[field];
    if (
      value !== undefined &&
      value !== null &&
      !(typeof value === "string" && isIsoCalendarDate(value))
    ) {
      throw new BadRequestException(`${field} must be a date in YYYY-MM-DD form`);
    }
  }
  if (record.frequency === "annual" && typeof record.date === "string") {
    record.endDate = annualRecordEndDate(record.date);
  }
  return record;
};

/** The accounts a write reads, to check a record's account link. */
export type TaxAccountReads = Pick<Repository<Account>, "findOne">;

const taxRecordNotFound = () => new NotFoundException("Tax record not found");

/**
 * A record's `accountId`, when it is a string, must name one of the same user's accounts that
 * fits the record's source (slice 7); null or absent means no link. Every refusal is the same
 * 400, so it never says whether another user's account id exists. Accounts are looked up once
 * per id for a bulk write.
 */
export async function assertTaxAccountLinks(
  accounts: TaxAccountReads,
  userId: string,
  records: ReadonlyArray<Partial<TaxRecord>>,
): Promise<void> {
  const found = new Map<string, Account | null>();
  for (const record of records) {
    const accountId = record.accountId;
    if (accountId === undefined || accountId === null) {
      continue;
    }
    if (typeof accountId !== "string" || !UUID_PATTERN.test(accountId)) {
      throw accountLinkRefusal();
    }
    if (record.source !== "rental" && record.source !== "savings") {
      throw accountLinkRefusal();
    }
    if (!found.has(accountId)) {
      found.set(accountId, await accounts.findOne({ where: { id: accountId, userId } }));
    }
    const account = found.get(accountId);
    if (!account || !accountFitsSource(record.source, account)) {
      throw accountLinkRefusal();
    }
  }
}

/** The repositories a tax record write uses. */
export interface TaxWriteRepos {
  records: Repository<TaxRecord>;
  accounts: TaxAccountReads;
}

const reposOf = (em: EntityManager): TaxWriteRepos => ({
  records: em.getRepository(TaxRecord),
  accounts: em.getRepository(Account),
});

/** Creates one record, as `POST tax-records` does; returns the saved row (receipt data included). */
export async function createTaxRecordWith(
  repos: TaxWriteRepos,
  userId: string,
  body: Partial<TaxRecord>,
): Promise<TaxRecord> {
  const picked = withAnnualEndDate({
    ...pickTaxRecordFields(body),
    userId,
  });
  await assertTaxAccountLinks(repos.accounts, userId, [picked]);
  if (typeof picked.receiptData === "string" && picked.receiptData.length > 0) {
    const id = picked.id ?? randomUUID();
    picked.id = id;
    picked.receiptData = encryptReceiptData(picked.receiptData, id);
  }
  const record = repos.records.create(picked);
  return repos.records.save(record).catch(rethrowAccountLinkError);
}

export function createTaxRecordIn(
  em: EntityManager,
  userId: string,
  body: Partial<TaxRecord>,
): Promise<TaxRecord> {
  return createTaxRecordWith(reposOf(em), userId, body);
}

/**
 * Merges an update into the user's record and saves it, as `PATCH tax-records/:id` does (the
 * caller has claimed the version, when one was asked for). Every rule is checked on the merged
 * record.
 */
export async function writeTaxRecordUpdate(
  repos: TaxWriteRepos,
  userId: string,
  id: string,
  body: UpdateTaxRecordRequest,
): Promise<TaxRecord> {
  const record = await repos.records.findOne({ where: { id, userId } });
  if (!record) {
    throw taxRecordNotFound();
  }
  // receiptData is not loaded (select: false), so an omitted field keeps the stored bytes.
  const picked = pickTaxRecordFields(body);
  if (typeof picked.receiptData === "string" && picked.receiptData.length > 0) {
    picked.receiptData = encryptReceiptData(picked.receiptData, record.id);
  }
  Object.assign(record, picked);
  assertMergedTaxRecordRules(record, picked);
  // The link is checked on the merged record too: a new source can stop fitting the account.
  if (picked.accountId !== undefined || picked.source !== undefined) {
    await assertTaxAccountLinks(repos.accounts, userId, [record]);
  }
  withAnnualEndDate(record);
  return repos.records.save(record).catch(rethrowAccountLinkError);
}

/**
 * The rules an update is checked against on the merged record that read no other row: a change to
 * one field can break them on its own. The account link (which reads the account) is checked by
 * the caller.
 */
export function assertMergedTaxRecordRules(
  record: Partial<TaxRecord>,
  picked: Partial<TaxRecord>,
): void {
  assertBroughtForwardRules(record);
  if (picked.category !== undefined || picked.source !== undefined) {
    assertKnownCategory(record);
  }
}

/** Claims `expected` on the user's record: 404 when it is not theirs, 412 when it changed. */
async function claimTaxRecord(
  em: EntityManager,
  userId: string,
  id: string,
  expected: Date,
): Promise<void> {
  const claim = await claimVersion(em.getRepository(TaxRecord), { id, userId }, expected);
  if (claim === "missing") {
    throw taxRecordNotFound();
  }
  if (claim === "stale") {
    throw preconditionFailed();
  }
}

/** An update at `expected` only, inside the caller's transaction. */
export async function updateTaxRecordIn(
  em: EntityManager,
  userId: string,
  id: string,
  body: UpdateTaxRecordRequest,
  expected: Date,
): Promise<TaxRecord> {
  await claimTaxRecord(em, userId, id, expected);
  return writeTaxRecordUpdate(reposOf(em), userId, id, body);
}

/** True when the record has a receipt attached (its bytes, or the metadata that goes with them). */
export async function taxRecordHasReceipt(
  em: EntityManager,
  userId: string,
  id: string,
): Promise<boolean> {
  return em
    .getRepository(TaxRecord)
    .createQueryBuilder("t")
    .where('"t"."id" = :id AND "t"."user_id" = :userId', { id, userId })
    .andWhere(
      '("t"."receipt_data" IS NOT NULL OR ("t"."receipt_filename" IS NOT NULL AND "t"."receipt_mime_type" IS NOT NULL))',
    )
    .getExists();
}

/**
 * Deletes the record at `expected` only (412 otherwise) and returns it as it was, with the ids of
 * the invoices synced to it (their link is ON DELETE SET NULL). With `keepIfReceipt`, a record
 * with a receipt attached is refused with a 409 and nothing is deleted.
 */
export async function deleteTaxRecordIn(
  em: EntityManager,
  userId: string,
  id: string,
  expected: Date,
  options: { keepIfReceipt?: boolean } = {},
): Promise<{ record: TaxRecord; invoiceIds: Array<string> }> {
  await claimTaxRecord(em, userId, id, expected);
  const repo = em.getRepository(TaxRecord);
  const record = await repo.findOne({ where: { id, userId }, lock: { mode: "pessimistic_write" } });
  if (!record) {
    throw taxRecordNotFound();
  }
  if (options.keepIfReceipt && (await taxRecordHasReceipt(em, userId, id))) {
    throw new ConflictException({
      code: "conflict",
      message: "This record has a receipt attached and cannot be deleted here.",
    });
  }
  const invoices: Array<{ id: string }> = await em.query(
    `SELECT "id" FROM "invoices" WHERE "tax_record_id" = $1 AND "user_id" = $2 ORDER BY "id"`,
    [id, userId],
  );
  await repo.delete({ id, userId });
  return { record, invoiceIds: invoices.map((i) => i.id) };
}

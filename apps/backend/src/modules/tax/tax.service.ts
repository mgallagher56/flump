import { randomUUID } from "node:crypto";
import { MAX_BULK_TAX_RECORDS as CONTRACT_MAX_BULK_TAX_RECORDS } from "@flump/api-contract";
import type {
  CreateTaxRecordRequest,
  TaxRecordCap,
  UpdateTaxRecordRequest,
} from "@flump/api-contract";
import { decryptReceiptData, encryptReceiptData, isEncryptedToken } from "@flump/banking/server";
import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import type { EntityManager } from "typeorm";
import { withVersionClaim } from "../../contract/etag";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, Page, PageRequest } from "../../contract/pagination";
import { Account } from "../../entities/account.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { sniffReceiptMime, validateReceipt } from "../../security/receipt-validation";
import {
  assertTaxAccountLinks,
  createTaxRecordWith,
  isIsoCalendarDate,
  pickTaxRecordFields,
  rethrowAccountLinkError,
  UUID_PATTERN,
  withAnnualEndDate,
  writeTaxRecordUpdate,
} from "./tax-writes";
import type { TaxAccountReads, TaxWriteRepos } from "./tax-writes";

export { annualRecordEndDate } from "./tax-writes";

/** GET /tax-records order: newest date first, id as tiebreak (keyset pagination, BE-09). */
const TAX_ORDER: KeysetOrder = {
  keys: [
    { column: '"t"."date"', kind: "date" },
    { column: '"t"."id"', kind: "uuid" },
  ],
  direction: "DESC",
};

/** A stored receipt that passed re-validation, ready to stream. */
export interface ReceiptFile {
  bytes: Buffer;
  type: string;
  filename: string | null;
}

/**
 * Maximum tax records (and capPreviousRecordIds items) accepted by one `POST tax-records/bulk`
 * request. A copied tax year or CSV import is a few dozen rows; 500 leaves ample headroom while
 * bounding the work done per request even though the route accepts an 8mb body. It is the
 * contract's own cap, re-checked here so it holds with CONTRACT_MODE=off.
 */
export const MAX_BULK_TAX_RECORDS = CONTRACT_MAX_BULK_TAX_RECORDS;

/** Tax record as returned to clients: never carries the receipt bytes. */
export type TaxRecordResponse = Omit<TaxRecord, "receiptData"> & { hasReceipt: boolean };

export const toTaxRecordResponse = (record: TaxRecord): TaxRecordResponse => {
  const { receiptData, ...rest } = record;
  // receiptData is `select: false`, so reads carry the metadata only; writes carry the data.
  const hasReceipt =
    (receiptData !== undefined && receiptData !== null) ||
    Boolean(rest.receiptFilename && rest.receiptMimeType);
  // An insert leaves unset nullable columns undefined on the saved entity (JSON would drop the
  // key), so they are normalised to null: create, bulk and reads all return the same shape.
  return {
    ...rest,
    endDate: rest.endDate ?? null,
    notes: rest.notes ?? null,
    receiptFilename: rest.receiptFilename ?? null,
    receiptMimeType: rest.receiptMimeType ?? null,
    accountId: rest.accountId ?? null,
    hasReceipt,
  };
};

export interface BulkTaxRecordsBody {
  records: Array<Partial<TaxRecord>>;
  capPreviousRecordIds?: Array<TaxRecordCap>;
}

@Injectable()
export class TaxService {
  private readonly logger = new Logger(TaxService.name);

  constructor(
    @InjectRepository(TaxRecord)
    private readonly taxRecordRepository: Repository<TaxRecord>,
    @InjectRepository(Account)
    private readonly accountRepository: TaxAccountReads,
  ) {}

  /**
   * `POST tax-records/bulk`: caps the previous records and creates the new ones in one
   * transaction (audit M3), so a failure part-way leaves nothing written. Everything is validated
   * before the transaction opens. Caps are scoped by `{ id, userId }`: another user's id matches
   * no row and changes nothing.
   */
  async createBulk(userId: string, body: BulkTaxRecordsBody): Promise<Array<TaxRecordResponse>> {
    if (Array.isArray(body?.records) && body.records.length > MAX_BULK_TAX_RECORDS) {
      throw new BadRequestException(
        `A bulk request may contain at most ${MAX_BULK_TAX_RECORDS} tax records`,
      );
    }
    if (
      Array.isArray(body?.capPreviousRecordIds) &&
      body.capPreviousRecordIds.length > MAX_BULK_TAX_RECORDS
    ) {
      throw new BadRequestException(
        `A bulk request may cap at most ${MAX_BULK_TAX_RECORDS} previous tax records`,
      );
    }

    const caps = Array.isArray(body?.capPreviousRecordIds) ? body.capPreviousRecordIds : [];
    for (const item of caps) {
      if (item === null || typeof item !== "object") {
        throw new BadRequestException("Each capPreviousRecordIds item must be an object");
      }
      if (typeof item.id !== "string" || !item.id || typeof item.endDate !== "string") {
        throw new BadRequestException("Each capPreviousRecordIds item needs an id and an endDate");
      }
      if (!UUID_PATTERN.test(item.id)) {
        throw new BadRequestException("Each capPreviousRecordIds id must be a uuid");
      }
      if (!isIsoCalendarDate(item.endDate)) {
        throw new BadRequestException(
          "capPreviousRecordIds endDate must be a date in YYYY-MM-DD form",
        );
      }
    }
    const picked = Array.isArray(body?.records)
      ? body.records.map((r) => {
          const item = withAnnualEndDate({ ...pickTaxRecordFields(r), userId });
          if (typeof item.receiptData === "string" && item.receiptData.length > 0) {
            const id = item.id ?? randomUUID();
            item.id = id;
            item.receiptData = encryptReceiptData(item.receiptData, id);
          }
          return item;
        })
      : [];
    if (caps.length === 0 && picked.length === 0) {
      return [];
    }
    await assertTaxAccountLinks(this.accountRepository, userId, picked);

    return this.inTransaction(async (records) => {
      for (const item of caps) {
        await records.update({ id: item.id, userId }, { endDate: item.endDate });
      }
      if (picked.length === 0) {
        return [];
      }
      const saved = await records.save(records.create(picked)).catch(rethrowAccountLinkError);
      return saved.map(toTaxRecordResponse);
    });
  }

  /** One keyset page of the user's records; `manager` runs it inside a caller's transaction. */
  async listRecords(
    userId: string,
    page: PageRequest,
    manager?: EntityManager,
  ): Promise<Page<TaxRecord>> {
    const qb = (manager?.getRepository(TaxRecord) ?? this.taxRecordRepository)
      .createQueryBuilder("t")
      .where("t.userId = :userId", { userId });
    return keysetPage(qb, TAX_ORDER, page);
  }

  async getRecord(userId: string, id: string): Promise<TaxRecord> {
    const record = await this.taxRecordRepository.findOne({ where: { id, userId } });
    if (!record) {
      throw new NotFoundException("Tax record not found");
    }
    return record;
  }

  /**
   * The receipt bytes, scoped by `{ id, userId }`. Re-validates the stored data, so a legacy row
   * that fails the N14 rules is a 404 rather than served content. A valid legacy plaintext receipt
   * (one `EncryptTaxReceipts1795200000000` did not reach) is encrypted in place on this first read
   * and then served.
   */
  async readReceipt(userId: string, id: string): Promise<ReceiptFile> {
    const record = await this.taxRecordRepository.findOne({
      where: { id, userId },
      select: { id: true, receiptFilename: true, receiptMimeType: true, receiptData: true },
    });
    const notFound = new NotFoundException("Receipt not found");
    if (!record?.receiptData) {
      throw notFound;
    }
    const legacyPlaintext = !isEncryptedToken(record.receiptData);
    let plaintextReceipt: string;
    let mime: ReturnType<typeof validateReceipt>;
    try {
      plaintextReceipt = legacyPlaintext
        ? record.receiptData
        : decryptReceiptData(record.receiptData, record.id);
      mime = validateReceipt({
        receiptFilename: record.receiptFilename,
        receiptMimeType: record.receiptMimeType,
        receiptData: plaintextReceipt,
      });
    } catch {
      throw notFound;
    }
    const bytes = Buffer.from(plaintextReceipt.slice(plaintextReceipt.indexOf(",") + 1), "base64");
    const type = mime ?? sniffReceiptMime(bytes);
    if (!type) {
      throw notFound;
    }
    if (legacyPlaintext) {
      await this.encryptLegacyReceipt(userId, record.id, plaintextReceipt);
    }
    return { bytes, type, filename: record.receiptFilename ?? null };
  }

  /**
   * Writes back the encrypted form of a legacy plaintext receipt. Only a row still holding that
   * exact plaintext is rewritten (a concurrent upload wins), and `updated_at` is kept so a read
   * does not change the record's ETag. A failure is logged and the read still succeeds: the next
   * read tries again.
   */
  private async encryptLegacyReceipt(userId: string, id: string, plaintext: string): Promise<void> {
    try {
      await this.taxRecordRepository
        .createQueryBuilder()
        .update()
        .set({
          receiptData: encryptReceiptData(plaintext, id),
          updatedAt: () => '"updated_at"',
        })
        .where(`"id" = :id AND "user_id" = :userId AND "receipt_data" = :plaintext`, {
          id,
          userId,
          plaintext,
        })
        .execute();
    } catch (error) {
      this.logger.warn(
        `Could not encrypt a legacy plaintext receipt on read: ${error instanceof Error ? error.name : "unknown error"}`,
      );
    }
  }

  async createRecord(userId: string, body: CreateTaxRecordRequest): Promise<TaxRecordResponse> {
    const saved = await createTaxRecordWith(this.repos(this.taxRecordRepository), userId, body);
    return toTaxRecordResponse(saved);
  }

  /** Conditional on `expected` when given (412 when stale, BE-09). */
  async updateRecord(
    userId: string,
    id: string,
    body: UpdateTaxRecordRequest,
    expected: Date | undefined,
  ): Promise<TaxRecord> {
    const notFound = () => new NotFoundException("Tax record not found");
    return withVersionClaim(
      this.taxRecordRepository,
      { id, user_id: userId },
      expected,
      notFound,
      (repository) => writeTaxRecordUpdate(this.repos(repository), userId, id, body),
    );
  }

  /** The repositories a write uses: `records` is the route's own, or its transaction's. */
  private repos(records: Repository<TaxRecord>): TaxWriteRepos {
    return { records, accounts: this.accountRepository };
  }

  async deleteRecord(userId: string, id: string): Promise<{ success: boolean }> {
    const record = await this.getRecord(userId, id);
    await this.taxRecordRepository.remove(record);
    return { success: true };
  }

  private inTransaction<T>(work: (records: Repository<TaxRecord>) => Promise<T>): Promise<T> {
    const manager = this.taxRecordRepository.manager;
    if (!manager?.transaction) {
      throw new Error("Tax bulk writes need a TypeORM manager to run transactionally");
    }
    return manager.transaction((em) => work(em.getRepository(TaxRecord)));
  }
}

import {
  DRIVE_FILE_ID_PATTERN,
  MAX_BULK_TAX_RECORDS as CONTRACT_MAX_BULK_TAX_RECORDS,
} from "@flump/api-contract";
import type {
  CreateTaxRecordRequest,
  ReceiptMimeType,
  TaxRecordCap,
  UpdateTaxRecordRequest,
} from "@flump/api-contract";
import { decryptReceiptData, isEncryptedToken } from "@flump/banking/server";
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import type { EntityManager } from "typeorm";
import { PlanService } from "../../billing/plan.service";
import { withVersionClaim } from "../../contract/etag";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, Page, PageRequest } from "../../contract/pagination";
import { Account } from "../../entities/account.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { ReceiptCleanup } from "../../receipts/receipt-cleanup";
import { RECEIPT_OBJECT_STORE } from "../../receipts/receipt-object-store";
import type { ReceiptObjectStore } from "../../receipts/receipt-object-store";
import {
  abandonReceiptKey,
  claimReceiptKey,
  getReceiptObject,
  putReceiptObject,
  ReceiptReservationLostError,
  reserveReceiptKey,
} from "../../receipts/receipt-objects";
import {
  receiptBytes,
  sniffReceiptMime,
  validateReceipt,
  validateReceiptFilename,
  validateReceiptUpload,
} from "../../security/receipt-validation";
import {
  assertReceiptAllowance,
  assertTaxAccountLinks,
  createTaxRecordWith,
  isIsoCalendarDate,
  pickTaxRecordFields,
  rethrowAccountLinkError,
  saveTaxRecordReceiptIn,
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
 * bounding the work done per request. It is the
 * contract's own cap, re-checked here so it holds with CONTRACT_MODE=off.
 */
export const MAX_BULK_TAX_RECORDS = CONTRACT_MAX_BULK_TAX_RECORDS;

/** Tax record as returned to clients: never the receipt bytes, its object key, size, or attach timestamp. */
export type TaxRecordResponse = Omit<
  TaxRecord,
  "receiptData" | "receiptKey" | "receiptSize" | "receiptAttachedAt"
> & {
  hasReceipt: boolean;
};

export const toTaxRecordResponse = (record: TaxRecord): TaxRecordResponse => {
  const {
    receiptData,
    receiptKey,
    receiptSize: _size,
    receiptAttachedAt: _attachedAt,
    ...rest
  } = record;
  // The receipt columns are `select: false`, so reads carry the metadata only.
  const hasReceipt =
    (receiptData !== undefined && receiptData !== null) ||
    (receiptKey !== undefined && receiptKey !== null) ||
    Boolean(rest.receiptFilename && rest.receiptMimeType);
  // An insert leaves unset nullable columns undefined on the saved entity (JSON would drop the
  // key), so they are normalised to null: create, bulk and reads all return the same shape.
  return {
    ...rest,
    endDate: rest.endDate ?? null,
    notes: rest.notes ?? null,
    receiptFilename: rest.receiptFilename ?? null,
    receiptMimeType: rest.receiptMimeType ?? null,
    receiptDriveFileId: rest.receiptDriveFileId ?? null,
    accountId: rest.accountId ?? null,
    hasReceipt,
  };
};

/** The file name a receipt upload carries, else `receipt.<ext>` for its type. */
const EXTENSION: Record<ReceiptMimeType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** The upload's file name from its percent-encoded header; 400 when it does not decode or fails. */
const receiptFilenameFrom = (header: unknown, mime: ReceiptMimeType): string => {
  if (header === undefined || header === null || header === "") {
    return `receipt.${EXTENSION[mime]}`;
  }
  // A repeated header arrives as a list: refused like any other malformed name.
  if (typeof header !== "string") {
    throw new BadRequestException("Invalid receipt filename");
  }
  let name: string;
  try {
    name = decodeURIComponent(header);
  } catch {
    throw new BadRequestException("Invalid receipt filename");
  }
  validateReceiptFilename(name);
  return name;
};

/**
 * The Drive file id from `X-Receipt-Drive-File-Id`, else null (a file from the device); 400 when
 * it is not a Drive id's shape. The id is only a link back: the bytes are checked as any upload.
 */
const receiptDriveFileIdFrom = (header: unknown): string | null => {
  if (header === undefined || header === null || header === "") {
    return null;
  }
  // A repeated header arrives as a list: refused like any other malformed id.
  if (typeof header !== "string" || !DRIVE_FILE_ID_PATTERN.test(header)) {
    throw new BadRequestException("Invalid Google Drive file id");
  }
  return header;
};

/** One receipt upload, as `PUT tax-records/:id/receipt` receives it. */
export interface ReceiptUpload {
  body: unknown;
  contentType: unknown;
  filenameHeader: unknown;
  /** `X-Receipt-Drive-File-Id`, when the file was picked from Google Drive. */
  driveFileIdHeader?: unknown;
  expected: Date | undefined;
}

export interface BulkTaxRecordsBody {
  records: Array<Partial<TaxRecord>>;
  capPreviousRecordIds?: Array<TaxRecordCap>;
}

@Injectable()
export class TaxService {
  constructor(
    @InjectRepository(TaxRecord)
    private readonly taxRecordRepository: Repository<TaxRecord>,
    @InjectRepository(Account)
    private readonly accountRepository: TaxAccountReads,
    @Inject(RECEIPT_OBJECT_STORE) private readonly receiptStore: ReceiptObjectStore,
    private readonly receiptCleanup: ReceiptCleanup,
    @Inject(PlanService) private readonly planService: Pick<PlanService, "assertWithinLimit">,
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
      ? body.records.map((r) => withAnnualEndDate({ ...pickTaxRecordFields(r), userId }))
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
   * The receipt file, scoped by `{ id, userId }`. A receipt in object storage is decrypted for
   * this record (another record's object never decrypts) and its type sniffed again. A receipt the
   * move job has not reached yet is read from the legacy `receipt_data` column and re-validated.
   * A missing object or one that fails those checks is a 404 rather than served content; a bucket
   * that fails or times out is a 503.
   */
  async readReceipt(userId: string, id: string): Promise<ReceiptFile> {
    const record = await this.taxRecordRepository.findOne({
      where: { id, userId },
      select: {
        id: true,
        receiptFilename: true,
        receiptMimeType: true,
        receiptKey: true,
        receiptData: true,
      },
    });
    const notFound = new NotFoundException("Receipt not found");
    if (record?.receiptKey) {
      let bytes: Buffer | null;
      try {
        bytes = await getReceiptObject(this.receiptStore, record.receiptKey, record.id);
      } catch {
        // The bucket failed or timed out: the receipt may well be there, so not a 404.
        throw new ServiceUnavailableException("Receipts cannot be read just now. Try again.");
      }
      const type = bytes ? sniffReceiptMime(bytes) : null;
      if (!bytes || !type) {
        throw notFound;
      }
      return { bytes, type, filename: record.receiptFilename ?? null };
    }
    if (!record?.receiptData) {
      throw notFound;
    }
    return legacyReceiptFile(record, notFound);
  }

  /**
   * Stores an uploaded receipt (`PUT tax-records/:id/receipt`): checks type, size and name, then
   * the record and the allowance (a quick refusal before any upload), encrypts the bytes for the
   * record, writes them under a new opaque key and saves the key on the record. The key is queued
   * for deletion before the write, and the save removes that entry in its own transaction, so an
   * object whose save failed (or never ran) is deleted by the clean-up.
   */
  async uploadReceipt(userId: string, id: string, upload: ReceiptUpload): Promise<TaxRecord> {
    const bytes = receiptBytes(upload.body);
    const mimeType = validateReceiptUpload(bytes, upload.contentType);
    const filename = receiptFilenameFrom(upload.filenameHeader, mimeType);
    const driveFileId = receiptDriveFileIdFrom(upload.driveFileIdHeader);
    const manager = this.taxRecordRepository.manager;
    if (!(await this.taxRecordRepository.exists({ where: { id, userId } }))) {
      throw new NotFoundException("Tax record not found");
    }
    await assertReceiptAllowance(manager, userId, id, bytes.length);
    await this.planService.assertWithinLimit(userId, "receipts_per_tax_year", {
      manager,
      taxRecordId: id,
    });

    const reservation = await reserveReceiptKey(manager);
    const { key } = reservation;
    try {
      await putReceiptObject(this.receiptStore, key, id, bytes);
      const { record, replaced } = await manager.transaction(async (em) => {
        const saved = await saveTaxRecordReceiptIn(
          em,
          userId,
          id,
          { key, size: bytes.length, mimeType, filename, driveFileId },
          upload.expected,
          (txEm) =>
            this.planService.assertWithinLimit(userId, "receipts_per_tax_year", {
              manager: txEm,
              taxRecordId: id,
            }),
        );
        await claimReceiptKey(em, reservation);
        return saved;
      });
      if (replaced) {
        this.receiptCleanup.kick();
      }
      return record;
    } catch (error) {
      await abandonReceiptKey(manager, key);
      this.receiptCleanup.kick();
      if (error instanceof ReceiptReservationLostError) {
        throw new ServiceUnavailableException("The receipt upload took too long. Try again.");
      }
      throw error;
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
    // The trigger on tax_records queues the receipt's object in the same statement.
    await this.taxRecordRepository.remove(record);
    this.receiptCleanup.kick();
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

/**
 * A receipt still in the legacy `receipt_data` column (encrypted text, or plaintext from before
 * SEC-D), re-validated by the old data URL rules. The move job takes these to object storage.
 */
function legacyReceiptFile(
  record: Pick<TaxRecord, "id" | "receiptFilename" | "receiptMimeType" | "receiptData">,
  notFound: NotFoundException,
): ReceiptFile {
  const stored = record.receiptData ?? "";
  let plaintext: string;
  let mime: ReturnType<typeof validateReceipt>;
  try {
    plaintext = isEncryptedToken(stored) ? decryptReceiptData(stored, record.id) : stored;
    mime = validateReceipt({
      receiptFilename: record.receiptFilename,
      receiptMimeType: record.receiptMimeType,
      receiptData: plaintext,
    });
  } catch {
    throw notFound;
  }
  const bytes = Buffer.from(plaintext.slice(plaintext.indexOf(",") + 1), "base64");
  const type = mime ?? sniffReceiptMime(bytes);
  if (!type) {
    throw notFound;
  }
  return { bytes, type, filename: record.receiptFilename ?? null };
}

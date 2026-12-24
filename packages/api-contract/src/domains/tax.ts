import { z } from "zod";
import { IsoDate, IsoDateTime, Money, Notes, ResponseMoney, Uuid } from "../primitives.js";

export const TAX_RECORD_TYPES = ["income", "expense"] as const;
export const TAX_RECORD_SOURCES = ["paye", "self-employed", "rental", "savings"] as const;
export const TAX_RECORD_FREQUENCIES = ["one-off", "monthly", "annual"] as const;

export const RECEIPT_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ReceiptImageMimeType = (typeof RECEIPT_IMAGE_MIME_TYPES)[number];

/** Every type a receipt can be stored as. AI reads the images only. */
export const RECEIPT_MIME_TYPES = [...RECEIPT_IMAGE_MIME_TYPES, "application/pdf"] as const;
export type ReceiptMimeType = (typeof RECEIPT_MIME_TYPES)[number];

const MIB = 1024 * 1024;

/**
 * The longest edge, in pixels, the web app shrinks a photo to before upload. About 2,000 px keeps
 * a till receipt's smallest print sharp when zoomed and is about 4 megapixels.
 */
export const RECEIPT_IMAGE_MAX_EDGE_PX = 2000;

/** The longest receipt file name the API keeps (the `receiptFilename` column's limit). */
export const RECEIPT_MAX_NAME_LENGTH = 255;

/**
 * JPEG qualities the apps try in turn until a shrunk image fits under `RECEIPT_MAX_IMAGE_BYTES`.
 * 0.82 keeps printed text sharp at 2,000 px; the lower steps are for busy photos that still do
 * not fit.
 */
export const RECEIPT_JPEG_QUALITIES = [0.82, 0.7, 0.6] as const;

/**
 * The size to draw a receipt image at: its long edge at most `RECEIPT_IMAGE_MAX_EDGE_PX`, the
 * shape kept, never enlarged, and never below 1 px.
 */
export const receiptShrunkSize = (width: number, height: number) => {
  const scale = Math.min(1, RECEIPT_IMAGE_MAX_EDGE_PX / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

/** The receipt's file name with a `.jpg` ending in place of its own ("receipt.jpg" if no stem). */
export const receiptJpegName = (name: string): string => {
  const stem = name.replace(/\.[^./\\]*$/, "");
  return `${stem || "receipt"}.jpg`;
};

/**
 * Largest image receipt the backend stores (2 MiB). A 2,000 px JPEG at the web app's quality is
 * usually 300 KB to 900 KB, so 2 MiB leaves room for a busy photo or a PNG screenshot that was
 * already small, and still refuses an unshrunk 12 megapixel phone photo.
 */
export const RECEIPT_MAX_IMAGE_BYTES = 2 * MIB;

/**
 * Largest PDF receipt the backend stores (4 MiB). PDFs are not shrunk: a digital invoice is tens
 * of KB, and a few scanned pages at 200 dpi fit well inside 4 MiB.
 */
export const RECEIPT_MAX_PDF_BYTES = 4 * MIB;

/** The largest receipt of a type, in bytes. */
export const receiptMaxBytes = (mime: ReceiptMimeType): number =>
  mime === "application/pdf" ? RECEIPT_MAX_PDF_BYTES : RECEIPT_MAX_IMAGE_BYTES;

/**
 * Receipt space per person (250 MiB), across all their tax records. At a typical 500 KB a shrunk
 * photo, that is about 500 receipts, many years of a landlord's or sole trader's costs.
 */
export const RECEIPT_ALLOWANCE_BYTES = 250 * MIB;

/**
 * `PUT tax-records/:id/receipt` sends the file's own name in this header, percent-encoded
 * (`encodeURIComponent`), since a header value cannot hold every character a file name can.
 */
export const RECEIPT_FILENAME_HEADER = "X-Receipt-Filename";

/**
 * `PUT tax-records/:id/receipt` sends this header when the person picked the file from their
 * Google Drive: the Drive file id, so the record can link back to the original. The upload is
 * still the file's own bytes, checked like any other. Without it the receipt has no Drive link.
 */
export const RECEIPT_DRIVE_FILE_ID_HEADER = "X-Receipt-Drive-File-Id";

/**
 * A Google Drive file id: letters, digits, `-` and `_`. Drive ids are about 33 characters today;
 * the range leaves room without letting a header carry anything else (a URL, a path, a script).
 */
export const DRIVE_FILE_ID_PATTERN = /^[\w-]{10,128}$/;

/** Error codes of a refused receipt upload (with `unsupported_media_type` for a refused type). */
export const RECEIPT_ERROR_CODES = {
  /** Over `receiptMaxBytes` for its type. */
  tooLarge: "receipt_too_large",
  /** Would take the person past `RECEIPT_ALLOWANCE_BYTES`. */
  allowanceFull: "receipt_allowance_full",
  /** A receipt sent inside the JSON body, which only `PUT tax-records/:id/receipt` takes now. */
  uploadMoved: "receipt_upload_moved",
} as const;

/**
 * The legacy PAYE salary category. The saved profile salary is the one salary figure (slice 6),
 * so a record can no longer be written as salary; migration RemovePayeSalaryRecords copied the
 * latest old one into an empty profile salary and removed them.
 */
export const LEGACY_PAYE_SALARY_CATEGORY = "paye_salary";

/**
 * Residential finance costs not relieved in earlier years (ITTOIA 2005 s.274AA(4)), entered as a
 * rental expense record in the year they are used. The engine reads the same id
 * (`FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY` in finance-engine).
 */
export const FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY = "finance_costs_brought_forward";

/**
 * A payment into the person's own pension (a personal pension or SIPP), before the provider's
 * top-up: a savings expense record. The engine reads the same id (`PERSONAL_PENSION_CATEGORY` in
 * finance-engine).
 */
export const PERSONAL_PENSION_CATEGORY = "personal_pension";

interface RecordShape {
  category?: string;
  source?: string;
  type?: string;
  frequency?: string;
}

/**
 * Why a record breaks the brought-forward rules, or null. That category is one figure for one
 * year, so it must be a rental expense and not monthly. Fields left out are not checked here, so
 * a partial update is checked again on the merged record (the backend's updateRecord).
 */
export const broughtForwardRuleError = (
  record: RecordShape,
): { path: "source" | "type" | "frequency"; message: string } | null => {
  if (record.category?.trim() !== FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY) {
    return null;
  }
  if (record.source !== undefined && record.source !== "rental") {
    return { path: "source", message: "Finance costs brought forward are rental records" };
  }
  if (record.type !== undefined && record.type !== "expense") {
    return { path: "type", message: "Finance costs brought forward are an expense" };
  }
  if (record.frequency === "monthly") {
    return { path: "frequency", message: "Finance costs brought forward are one figure a year" };
  }
  return null;
};

/**
 * The categories a record can be written with, one list per source: the ids the finance engine
 * counts (`ALL_TAX_CATEGORIES` in finance-engine `tax-calculator.ts`), without the legacy PAYE
 * salary. The engine leaves out any category it does not list, so the contract accepts only
 * these. Stored rows with other categories stay readable and deletable (`TaxRecordDto` is not
 * checked).
 *
 * The contract holds the ids itself, with no import of the engine: scripts load the contract's
 * source before anything is built, and the engine resolves to its build output. A contract test
 * (`tax.requests.test.ts`) fails if these lists and the engine's ever differ.
 */
export const TAX_RECORD_CATEGORIES = {
  paye: ["paye_bonus", "paye_benefit", "paye_pension"],
  "self-employed": [
    "self_employed_income",
    "office_costs",
    "travel_costs",
    "clothing_costs",
    "staff_costs",
    "premises_costs",
    "legal_finance_fees",
    "advertising_marketing",
    "stock_raw_materials",
    "other_expenses",
  ],
  rental: [
    "rental_income",
    "rent_rates_insurance",
    "legal_management_fees",
    "repairs_maintenance",
    "replace_domestic_items",
    "services_costs",
    "mortgage_interest",
    FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY,
  ],
  savings: [
    "savings_interest",
    "dividend_income",
    "isa_interest",
    "investment_fees",
    PERSONAL_PENSION_CATEGORY,
  ],
} as const satisfies Readonly<Record<(typeof TAX_RECORD_SOURCES)[number], ReadonlyArray<string>>>;

const PENSION_PAYMENT_TYPE_MESSAGE = "A pension payment is an expense";
const UNKNOWN_CATEGORY_MESSAGE = "Choose a category from the list for this income source";

const isTaxRecordSource = (source: string): source is (typeof TAX_RECORD_SOURCES)[number] =>
  (TAX_RECORD_SOURCES as ReadonlyArray<string>).includes(source);

const isListedCategory = (source: string | undefined, category: string): boolean =>
  source === undefined
    ? Object.values(TAX_RECORD_CATEGORIES).some((list) =>
        (list as ReadonlyArray<string>).includes(category),
      )
    : isTaxRecordSource(source) &&
      (TAX_RECORD_CATEGORIES[source] as ReadonlyArray<string>).includes(category);

/**
 * Why a record's category is not one it can be written with, or null. With no source (a partial
 * update) the category only has to be on some list; the backend checks the merged record.
 */
export const taxCategoryError = (
  record: RecordShape,
): { path: "category"; message: string } | null => {
  const category = record.category?.trim();
  if (category === undefined || category === LEGACY_PAYE_SALARY_CATEGORY) {
    return null;
  }
  if (category === PERSONAL_PENSION_CATEGORY && record.type === "income") {
    return { path: "category", message: PENSION_PAYMENT_TYPE_MESSAGE };
  }
  return isListedCategory(record.source, category)
    ? null
    : { path: "category", message: UNKNOWN_CATEGORY_MESSAGE };
};

const recordRules = (record: RecordShape, ctx: z.RefinementCtx) => {
  const error = broughtForwardRuleError(record) ?? taxCategoryError(record);
  if (error) {
    ctx.addIssue({ code: "custom", path: [error.path], message: error.message });
  }
};

const taxRecordFields = {
  type: z.enum(TAX_RECORD_TYPES),
  source: z.enum(TAX_RECORD_SOURCES),
  category: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine((category) => category !== LEGACY_PAYE_SALARY_CATEGORY, {
      message: "Salary is saved on your profile, not as a tax record",
    }),
  name: z.string().trim().min(1).max(120),
  amount: Money,
  frequency: z.enum(TAX_RECORD_FREQUENCIES),
  date: IsoDate,
  endDate: IsoDate.nullable(),
  notes: Notes.nullable(),
  receiptFilename: z.string().max(255).nullable(),
  receiptMimeType: z.enum(RECEIPT_MIME_TYPES).nullable(),
  /**
   * Only null is accepted: it removes the receipt. A file is sent as raw bytes to
   * `PUT tax-records/:id/receipt`; a string here is refused with `receipt_upload_moved`. Kept a
   * string in the schema so the request shape does not narrow under older clients.
   */
  receiptData: z.string().nullable(),
  /**
   * The account the record describes (slice 7): a rental Property or its buy-to-let mortgage for
   * a rental record, a savings or investment account for a savings record, a pension account for a
   * pension payment. Null clears the link. The backend checks the account is the caller's own and
   * fits the record.
   */
  accountId: Uuid.nullable(),
};

/** `frequency` defaults to "one-off" in the column, so it is optional on create. */
const CreateTaxRecordFields = z.strictObject({
  ...taxRecordFields,
  frequency: taxRecordFields.frequency.optional(),
  endDate: taxRecordFields.endDate.optional(),
  notes: taxRecordFields.notes.optional(),
  receiptFilename: taxRecordFields.receiptFilename.optional(),
  receiptMimeType: taxRecordFields.receiptMimeType.optional(),
  receiptData: taxRecordFields.receiptData.optional(),
  accountId: taxRecordFields.accountId.optional(),
});

export const CreateTaxRecordRequest = CreateTaxRecordFields.superRefine(recordRules);

export const UpdateTaxRecordRequest = CreateTaxRecordFields.partial().superRefine(recordRules);

/**
 * The fields an agent change set may set on a tax record: the app's own request fields and rules,
 * without the receipt (never settable or returned to an agent) and without the account link (an
 * agent has no way to name an account by its id yet, so a change never moves the link).
 */
const TAX_RECORD_CHANGE_OMIT = {
  receiptFilename: true,
  receiptMimeType: true,
  receiptData: true,
  accountId: true,
} as const;

/** `stage_changes` add of a `tax_record`: CreateTaxRecordRequest without receipt and link. */
export const CreateTaxRecordChangeRequest =
  CreateTaxRecordFields.omit(TAX_RECORD_CHANGE_OMIT).superRefine(recordRules);
export type CreateTaxRecordChangeRequest = z.infer<typeof CreateTaxRecordChangeRequest>;

/** `stage_changes` edit of a `tax_record`: UpdateTaxRecordRequest without receipt and link. */
export const UpdateTaxRecordChangeRequest = CreateTaxRecordFields.omit(TAX_RECORD_CHANGE_OMIT)
  .partial()
  .superRefine(recordRules);
export type UpdateTaxRecordChangeRequest = z.infer<typeof UpdateTaxRecordChangeRequest>;

/** Most records (and most caps) one `POST tax-records/bulk` accepts; the backend handler enforces it too. */
export const MAX_BULK_TAX_RECORDS = 500;

/** One previous-year record to close: web sends `{id, endDate}` pairs (CopyTaxYearModal). */
export const TaxRecordCap = z.strictObject({ id: z.uuid(), endDate: IsoDate });
export type TaxRecordCap = z.infer<typeof TaxRecordCap>;

export const BulkCreateTaxRecordsRequest = z.strictObject({
  records: z.array(CreateTaxRecordRequest).max(MAX_BULK_TAX_RECORDS),
  capPreviousRecordIds: z.array(TaxRecordCap).max(MAX_BULK_TAX_RECORDS).optional(),
});
export type BulkCreateTaxRecordsRequest = z.infer<typeof BulkCreateTaxRecordsRequest>;

/** `POST tax-records/bulk-delete`: the records the person confirmed, by id. */
export const BulkDeleteTaxRecordsRequest = z.strictObject({
  ids: z.array(Uuid).min(1).max(MAX_BULK_TAX_RECORDS),
});
export type BulkDeleteTaxRecordsRequest = z.infer<typeof BulkDeleteTaxRecordsRequest>;

/** How many of them were there to delete: one already gone, or not the caller's, is not counted. */
export const BulkDeleteTaxRecordsResponse = z.strictObject({
  deleted: z.number().int().nonnegative(),
});
export type BulkDeleteTaxRecordsResponse = z.infer<typeof BulkDeleteTaxRecordsResponse>;

/**
 * A tax record as the client receives it. Never carries `receiptData` (the bytes come only from
 * `GET tax-records/:id/receipt`); `hasReceipt` says whether there are any. Nullable columns are
 * always present (null when unset), on reads and writes alike. `userId` is the caller's own id.
 */
export const TaxRecordDto = z.strictObject({
  id: Uuid,
  userId: z.string(),
  type: z.enum(TAX_RECORD_TYPES),
  source: z.enum(TAX_RECORD_SOURCES),
  category: z.string(),
  name: z.string(),
  amount: ResponseMoney,
  frequency: z.enum(TAX_RECORD_FREQUENCIES),
  date: IsoDate,
  endDate: IsoDate.nullable(),
  notes: z.string().nullable(),
  receiptFilename: z.string().nullable(),
  receiptMimeType: z.enum(RECEIPT_MIME_TYPES).nullable(),
  /**
   * The Google Drive file the receipt was copied from, or null (uploaded from the device, or no
   * receipt). Only a link back: the receipt itself is Flump's own copy. Null from an older backend.
   */
  receiptDriveFileId: z.string().regex(DRIVE_FILE_ID_PATTERN).nullable().default(null),
  /** The account the record describes, or null (slice 7). */
  accountId: Uuid.nullable(),
  hasReceipt: z.boolean(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type TaxRecordDto = z.infer<typeof TaxRecordDto>;

/** `GET tax-records` and `POST tax-records/bulk` (the created records; `[]` for a cap-only call). */
export const TaxRecordListResponse = z.array(TaxRecordDto);
export type TaxRecordListResponse = z.infer<typeof TaxRecordListResponse>;

/** `GET tax-records/:id`, `POST tax-records` and `PATCH tax-records/:id`. */
export const TaxRecordResponse = TaxRecordDto;
export type TaxRecordResponse = z.infer<typeof TaxRecordResponse>;

/** `DELETE tax-records/:id`. */
export const DeleteTaxRecordResponse = z.strictObject({ success: z.literal(true) });
export type DeleteTaxRecordResponse = z.infer<typeof DeleteTaxRecordResponse>;

// Parsed request types (z.output: what a handler receives in enforce mode).
export type CreateTaxRecordRequest = z.infer<typeof CreateTaxRecordRequest>;
export type UpdateTaxRecordRequest = z.infer<typeof UpdateTaxRecordRequest>;

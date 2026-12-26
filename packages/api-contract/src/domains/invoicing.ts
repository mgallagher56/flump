import { z } from "zod";
import { pageQueryShape } from "../pagination.js";
import {
  hasAtMostTwoDecimals,
  IsoDate,
  IsoDateTime,
  MoneyNonNegative,
  Notes,
  Percent,
  ResponseMoney,
  Uuid,
} from "../primitives.js";

export const INVOICE_STATUSES = ["draft", "issued", "paid", "void"] as const;
export const InvoiceStatus = z.enum(INVOICE_STATUSES);
export type InvoiceStatus = z.infer<typeof InvoiceStatus>;

export const WORK_LOG_INCOME_SOURCES = ["self-employed"] as const;
export const WorkLogIncomeSource = z.enum(WORK_LOG_INCOME_SOURCES);
export type WorkLogIncomeSource = z.infer<typeof WorkLogIncomeSource>;

export const HoursWorked = z
  .number()
  .finite()
  .min(0)
  .max(10_000)
  .refine(hasAtMostTwoDecimals, "hoursWorked must have at most 2 decimal places");

const TrimmedName200 = z.string().trim().min(1).max(200);
const TrimmedAddress500 = z.string().trim().min(1).max(500);
const TrimmedEmail = z.string().trim().email().max(254);
const TrimmedVatNumber = z.string().trim().min(1).max(32);

export const InvoicingSettingsDto = z.strictObject({
  id: Uuid.nullable(),
  defaultHourlyRate: ResponseMoney.nullable(),
  businessName: z.string().nullable(),
  businessAddress: z.string().nullable(),
  businessEmail: z.string().nullable(),
  vatNumber: z.string().nullable(),
  invoicePrefix: z.string(),
  nextInvoiceSequence: z.number().int().min(1),
  defaultPaymentTermsDays: z.number().int().min(0),
  createdAt: IsoDateTime.nullable(),
  updatedAt: IsoDateTime.nullable(),
});
export type InvoicingSettingsDto = z.infer<typeof InvoicingSettingsDto>;

export const InvoicingSettingsResponse = z.strictObject({
  settings: InvoicingSettingsDto,
});
export type InvoicingSettingsResponse = z.infer<typeof InvoicingSettingsResponse>;

export const UpdateInvoicingSettingsRequest = z.strictObject({
  defaultHourlyRate: MoneyNonNegative.nullable().optional(),
  businessName: TrimmedName200.nullable().optional(),
  businessAddress: TrimmedAddress500.nullable().optional(),
  businessEmail: TrimmedEmail.nullable().optional(),
  vatNumber: TrimmedVatNumber.nullable().optional(),
  invoicePrefix: z.string().trim().min(1).max(20).optional(),
  nextInvoiceSequence: z.number().int().min(1).max(999_999_999).optional(),
  defaultPaymentTermsDays: z.number().int().min(0).max(365).optional(),
});
export type UpdateInvoicingSettingsRequest = z.infer<typeof UpdateInvoicingSettingsRequest>;

/**
 * The business details printed on every invoice, issued and sent ones included (the PDF reads
 * the settings when it is made). An agent may propose a change to them, but a change set that
 * changes any of them is saved only after the user confirms a warning in Flump
 * (`confirmBusinessDetails` on CommitImportRequest; owner decision, 11 December 2026).
 */
export const INVOICING_BUSINESS_DETAIL_FIELDS = [
  "businessName",
  "businessEmail",
  "businessAddress",
  "vatNumber",
] as const;

/**
 * Characters that can hide or reorder text: format characters (\p{Cf}: zero-width spaces and
 * joiners, bidirectional overrides), control characters (\p{Cc}), the line and paragraph
 * separators (\p{Zl}, \p{Zp}), private use characters (\p{Co}) and the fillers that draw as
 * blank space (Hangul fillers U+115F, U+1160, U+3164, U+FFA0 and the blank Braille pattern
 * U+2800). In a business detail they could make the warning show one thing and the invoice print
 * another. The address may keep line breaks (\n, \r), as the form's text area takes them. The import
 * review model's payment details check takes out the same set (finance-engine imports/review.ts,
 * foldForCheck).
 */
const HIDDEN_CHARACTER = /[\p{Cf}\p{Cc}\p{Zl}\p{Zp}\p{Co}ᅟᅠㅤﾠ⠀]/u;

/** True when the text holds a hidden character, line breaks aside when allowed. */
function hasHiddenCharacter(text: string, lineBreaks: boolean): boolean {
  for (const ch of text) {
    if (HIDDEN_CHARACTER.test(ch) && !(lineBreaks && (ch === "\n" || ch === "\r"))) {
      return true;
    }
  }
  return false;
}

/** Saved text on one line with nothing hidden in it, for a warning that quotes it. */
export const plainLine = (text: string): string =>
  Array.from(text, (ch) => (hasHiddenCharacter(ch, false) ? " " : ch))
    .join("")
    .replaceAll(/\s+/gu, " ")
    .trim();

/** The form's rule for a business detail, refusing hidden characters first (on the raw text). */
const agentText = <T extends z.ZodType<string, string>>(rule: T, lineBreaks = false) =>
  z
    .string()
    .refine((text) => !hasHiddenCharacter(text, lineBreaks), "must not contain hidden characters")
    .pipe(rule)
    .nullable()
    .optional();

/**
 * The invoicing settings an agent may propose changes to in a change set: the form's own schema,
 * with the form's own rules. The business name, email, address and VAT number were refused until
 * the owner decided on 11 December 2026 that an agent may propose them, the rows starting unticked
 * and the save needing a warning the user confirms (INVOICING_BUSINESS_DETAIL_FIELDS). An agent's
 * business detail is also refused, on its own key, when it holds a control or format character.
 */
export const AgentUpdateInvoicingSettingsRequest = UpdateInvoicingSettingsRequest.extend({
  businessName: agentText(TrimmedName200),
  businessAddress: agentText(TrimmedAddress500, true),
  businessEmail: agentText(TrimmedEmail),
  vatNumber: agentText(TrimmedVatNumber),
});
export type AgentUpdateInvoicingSettingsRequest = z.infer<
  typeof AgentUpdateInvoicingSettingsRequest
>;

export const WorkLogEntryDto = z.strictObject({
  id: Uuid,
  date: IsoDate,
  description: z.string(),
  hoursWorked: ResponseMoney,
  hourlyRate: ResponseMoney,
  amount: ResponseMoney,
  clientName: z.string().nullable(),
  incomeSource: WorkLogIncomeSource,
  invoiceId: Uuid.nullable(),
  notes: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type WorkLogEntryDto = z.infer<typeof WorkLogEntryDto>;

export const WorkLogEntryResponse = z.strictObject({
  entry: WorkLogEntryDto,
});
export type WorkLogEntryResponse = z.infer<typeof WorkLogEntryResponse>;

export const WorkLogEntryListResponse = z.strictObject({
  entries: z.array(WorkLogEntryDto),
  nextCursor: z.string().nullable(),
});
export type WorkLogEntryListResponse = z.infer<typeof WorkLogEntryListResponse>;

export const CreateWorkLogEntryRequest = z.strictObject({
  date: IsoDate,
  description: z.string().trim().min(1).max(500),
  hoursWorked: HoursWorked,
  hourlyRate: MoneyNonNegative,
  clientName: TrimmedName200.nullable().optional(),
  incomeSource: WorkLogIncomeSource.optional(),
  notes: Notes.nullable().optional(),
});
export type CreateWorkLogEntryRequest = z.infer<typeof CreateWorkLogEntryRequest>;

export const UpdateWorkLogEntryRequest = z.strictObject({
  date: IsoDate.optional(),
  description: z.string().trim().min(1).max(500).optional(),
  hoursWorked: HoursWorked.optional(),
  hourlyRate: MoneyNonNegative.optional(),
  clientName: TrimmedName200.nullable().optional(),
  incomeSource: WorkLogIncomeSource.optional(),
  notes: Notes.nullable().optional(),
});
export type UpdateWorkLogEntryRequest = z.infer<typeof UpdateWorkLogEntryRequest>;

export const DeleteWorkLogEntryResponse = z.strictObject({
  id: Uuid,
});
export type DeleteWorkLogEntryResponse = z.infer<typeof DeleteWorkLogEntryResponse>;

export const WorkLogListQuery = z.strictObject({
  ...pageQueryShape("workLogs"),
  fromDate: IsoDate.optional(),
  toDate: IsoDate.optional(),
  billed: z.enum(["true", "false"]).optional(),
  invoiceId: Uuid.optional(),
  incomeSource: WorkLogIncomeSource.optional(),
});
export type WorkLogListQuery = z.infer<typeof WorkLogListQuery>;

export const InvoiceLineDto = z.strictObject({
  date: IsoDate,
  description: z.string(),
  hoursWorked: ResponseMoney,
  hourlyRate: ResponseMoney,
  amount: ResponseMoney,
  notes: z.string().nullable(),
});
export type InvoiceLineDto = z.infer<typeof InvoiceLineDto>;

export const InvoiceDto = z.strictObject({
  id: Uuid,
  invoiceNumber: z.string(),
  status: InvoiceStatus,
  clientName: z.string(),
  clientEmail: z.string().nullable(),
  clientAddress: z.string().nullable(),
  issueDate: IsoDate,
  dueDate: IsoDate,
  paidDate: IsoDate.nullable(),
  taxYear: z.string(),
  lineCount: z.number().int().min(0),
  totalHours: ResponseMoney,
  subtotal: ResponseMoney,
  vatRatePct: Percent.nullable(),
  vatAmount: ResponseMoney,
  total: ResponseMoney,
  notes: z.string().nullable(),
  taxRecordId: Uuid.nullable(),
  entries: z.array(WorkLogEntryDto),
  /** A void invoice's lines as they were when it was voided; null when they were not kept. */
  voidedLines: z.array(InvoiceLineDto).nullable().default(null),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type InvoiceDto = z.infer<typeof InvoiceDto>;

export const InvoiceResponse = z.strictObject({
  invoice: InvoiceDto,
});
export type InvoiceResponse = z.infer<typeof InvoiceResponse>;

export const InvoiceListResponse = z.strictObject({
  invoices: z.array(InvoiceDto),
  nextCursor: z.string().nullable(),
});
export type InvoiceListResponse = z.infer<typeof InvoiceListResponse>;

const IGNORABLE_CHARACTER = /[\p{Default_Ignorable_Code_Point}\p{Cs}]/u;

/** An invoice number a person types: up to 50 characters, none of them hidden. */
export const OwnInvoiceNumber = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .refine(
    (text) => !hasHiddenCharacter(text, false) && !IGNORABLE_CHARACTER.test(text),
    "must not contain hidden characters",
  );

export const CreateInvoiceRequest = z.strictObject({
  workLogEntryIds: z.array(Uuid).min(1).max(200),
  clientName: TrimmedName200,
  clientEmail: TrimmedEmail.nullable().optional(),
  clientAddress: TrimmedAddress500.nullable().optional(),
  issueDate: IsoDate,
  dueDate: IsoDate.optional(),
  vatRatePct: Percent.nullable().optional(),
  notes: Notes.nullable().optional(),
  /** The invoice's own number, for one sent before; left out, it takes the next in the sequence. */
  invoiceNumber: OwnInvoiceNumber.optional(),
});
export type CreateInvoiceRequest = z.infer<typeof CreateInvoiceRequest>;

/** A client name an agent proposes: shown again in the warning before an invoice is issued. */
const ProposedClientName = TrimmedName200.refine(
  (text) => !hasHiddenCharacter(text, false),
  "must not contain hidden characters",
);

/** A draft an agent proposes: the form's own rules, with nothing hidden in the client name. */
export const ProposedInvoice = CreateInvoiceRequest.extend({ clientName: ProposedClientName });

export const UpdateInvoiceRequest = z.strictObject({
  workLogEntryIds: z.array(Uuid).min(1).max(200).optional(),
  clientName: TrimmedName200.optional(),
  clientEmail: TrimmedEmail.nullable().optional(),
  clientAddress: TrimmedAddress500.nullable().optional(),
  issueDate: IsoDate.optional(),
  dueDate: IsoDate.optional(),
  vatRatePct: Percent.nullable().optional(),
  notes: Notes.nullable().optional(),
  invoiceNumber: OwnInvoiceNumber.optional(),
});
export type UpdateInvoiceRequest = z.infer<typeof UpdateInvoiceRequest>;

/**
 * What a connected AI app can propose for a saved invoice: a draft's fields, that it is issued or
 * paid, or that its income goes to Self Assessment. The person confirms the last three in the review.
 */
export const ProposedInvoiceEdit = UpdateInvoiceRequest.extend({
  clientName: ProposedClientName.optional(),
  status: z.enum(["issued", "paid"]).optional(),
  paidDate: IsoDate.optional(),
  addToSelfAssessment: z.literal(true).optional(),
}).superRefine(({ status, paidDate, addToSelfAssessment }, ctx) => {
  if (addToSelfAssessment && status === "issued") {
    ctx.addIssue({
      code: "custom",
      path: ["addToSelfAssessment"],
      message: "Only a paid invoice is added to Self Assessment.",
    });
  }
  if ((status === "paid") !== (paidDate !== undefined)) {
    ctx.addIssue({
      code: "custom",
      path: ["paidDate"],
      message: "Send paidDate with status paid, and only then.",
    });
  }
});
export type ProposedInvoiceEdit = z.infer<typeof ProposedInvoiceEdit>;

export const IssueInvoiceRequest = z.strictObject({});
export type IssueInvoiceRequest = z.infer<typeof IssueInvoiceRequest>;

export const MarkInvoicePaidRequest = z.strictObject({
  paidDate: IsoDate,
  /** Also add the invoice's subtotal to Self Assessment as self-employed income, in one step. */
  addToSelfAssessment: z.boolean().optional(),
});
export type MarkInvoicePaidRequest = z.infer<typeof MarkInvoicePaidRequest>;

export const MarkInvoiceUnpaidRequest = z.strictObject({});
export type MarkInvoiceUnpaidRequest = z.infer<typeof MarkInvoiceUnpaidRequest>;

export const ChangeInvoicePaidDateRequest = z.strictObject({
  paidDate: IsoDate,
});
export type ChangeInvoicePaidDateRequest = z.infer<typeof ChangeInvoicePaidDateRequest>;

export const VoidInvoiceRequest = z.strictObject({});
export type VoidInvoiceRequest = z.infer<typeof VoidInvoiceRequest>;

export const RestoreInvoiceToDraftRequest = z.strictObject({});
export type RestoreInvoiceToDraftRequest = z.infer<typeof RestoreInvoiceToDraftRequest>;

export const SyncInvoiceToTaxRequest = z.strictObject({});
export type SyncInvoiceToTaxRequest = z.infer<typeof SyncInvoiceToTaxRequest>;

export const DeleteInvoiceResponse = z.strictObject({
  id: Uuid,
});
export type DeleteInvoiceResponse = z.infer<typeof DeleteInvoiceResponse>;

export const InvoiceListQuery = z.strictObject({
  ...pageQueryShape("invoices"),
  status: InvoiceStatus.optional(),
  fromDate: IsoDate.optional(),
  toDate: IsoDate.optional(),
});
export type InvoiceListQuery = z.infer<typeof InvoiceListQuery>;

/**
 * The work timer (21 Dec 2026): one running timer per person, held on the server so it keeps
 * running when the app closes and shows on every device. Stopping it saves the time to the work
 * log, as hours on a new entry or added to the unbilled entry it was started from.
 */
export const WorkTimerDto = z.strictObject({
  id: Uuid,
  startedAt: IsoDateTime,
  description: z.string(),
  clientName: z.string().nullable(),
  hourlyRate: ResponseMoney,
  /** The unbilled entry the time is added to on stop; null saves a new entry. */
  workLogEntryId: Uuid.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type WorkTimerDto = z.infer<typeof WorkTimerDto>;

/** The running timer, or null when none is running. */
export const WorkTimerResponse = z.strictObject({
  timer: WorkTimerDto.nullable(),
});
export type WorkTimerResponse = z.infer<typeof WorkTimerResponse>;

/**
 * Starts the timer. From an entry (`workLogEntryId`), the description, client and rate come from
 * that entry and the fields here are not sent; otherwise `description` and `hourlyRate` are
 * required. "I started earlier" is `startedMinutesAgo` (counted back from the server's clock, so a
 * device clock that is off does not move it) or `startedAt` (a time a device recorded while
 * offline); either is at most 24 hours ago and not in the future. Left out, the server's clock
 * starts it.
 */
export const StartWorkTimerRequest = z
  .strictObject({
    description: z.string().trim().min(1).max(500).optional(),
    clientName: TrimmedName200.nullable().optional(),
    hourlyRate: MoneyNonNegative.optional(),
    workLogEntryId: Uuid.optional(),
    startedAt: IsoDateTime.optional(),
    startedMinutesAgo: z.number().int().min(0).max(1440).optional(),
  })
  .refine(
    (body) => body.startedAt === undefined || body.startedMinutesAgo === undefined,
    "send startedAt or startedMinutesAgo, not both",
  )
  .refine(
    (body) =>
      body.workLogEntryId !== undefined
        ? body.description === undefined &&
          body.clientName === undefined &&
          body.hourlyRate === undefined
        : body.description !== undefined && body.hourlyRate !== undefined,
    "send workLogEntryId alone, or description and hourlyRate",
  );
export type StartWorkTimerRequest = z.infer<typeof StartWorkTimerRequest>;

/**
 * Stops the timer and saves the time. `id` is the timer the screen showed: a different running
 * timer (this one was stopped on another device and a new one started) is not stopped, the answer
 * is 404. `stoppedAt` (not before the start, not in the future) is for a stop made on a device
 * that was offline; left out, the server's clock stops it.
 */
export const StopWorkTimerRequest = z.strictObject({
  id: Uuid,
  stoppedAt: IsoDateTime.optional(),
});
export type StopWorkTimerRequest = z.infer<typeof StopWorkTimerRequest>;

export const StopWorkTimerResponse = z.strictObject({
  /** The entry the time was saved to. */
  entry: WorkLogEntryDto,
  /** The hours this stop added (to 2 decimal places). */
  hoursAdded: ResponseMoney,
  /** "added" when the time went onto the entry the timer was started from, "created" otherwise. */
  savedAs: z.enum(["added", "created"]),
});
export type StopWorkTimerResponse = z.infer<typeof StopWorkTimerResponse>;

export const DiscardWorkTimerResponse = z.strictObject({
  id: Uuid,
});
export type DiscardWorkTimerResponse = z.infer<typeof DiscardWorkTimerResponse>;

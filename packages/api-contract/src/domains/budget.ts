import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import { z } from "zod";
import { IsoDateTime, ResponseMoney, Uuid } from "../primitives.js";
import { AccountOwnership } from "./accounts.js";
import {
  AMOUNT_CHANGES,
  BUDGET_SHARE_DESCRIPTION,
  DUE_MONTHS,
  END_MONTH,
  ONE_OFF,
  PAYMENT_DAY,
  START_MONTH,
} from "./budget-descriptions.js";

export const BUDGET_FREQUENCIES = ["monthly", "annual", "weekly"] as const;
export const BudgetFrequency = z.enum(BUDGET_FREQUENCIES);

/** Budget categories stay open: web sends "living" and custom categories. */
export const BudgetCategory = z.string().trim().min(1).max(64);

/**
 * The saved fact a budget line is linked to (`budget_entries.link_kind`, system audit decision 1):
 * "take_home" (the profile's take-home pay), "housing" (the saved rent, mortgage payment or
 * household contribution), "savings" (one savings or investment account's monthly saving) or
 * "debt" (one card, loan or overdraft's monthly payment). A linked line's stored amount is never
 * read. "savings" and "debt" name their account in `linkAccountId`.
 */
export const BUDGET_ENTRY_LINK_KINDS = ["take_home", "housing", "savings", "debt"] as const;
export const BudgetEntryLinkKind = z.enum(BUDGET_ENTRY_LINK_KINDS);
export type BudgetEntryLinkKind = z.infer<typeof BudgetEntryLinkKind>;

/**
 * A budget line's stored share (E34 C1, one home per value): 1 to 99 on a joint line. A line
 * linked to take-home pay, a savings account or a debt is always sole with no share.
 */
export const BudgetSharePercent = z
  .number()
  .int()
  .min(1)
  .max(99)
  .meta({ description: BUDGET_SHARE_DESCRIPTION });

export const BudgetPaymentDay = z.number().int().min(1).max(31).meta({ description: PAYMENT_DAY });

/** A calendar month, "YYYY-MM". */
export const BudgetMonth = z
  .string()
  .regex(/^[12]\d{3}-(?:0[1-9]|1[0-2])$/)
  .meta({ description: 'A calendar month, "YYYY-MM"' });

/** Most custom budget categories one user may keep (audit L2), and the longest name. */
export const MAX_CUSTOM_BUDGET_CATEGORIES = 50;
export const MAX_BUDGET_CATEGORY_NAME_LENGTH = MAX_BUDGET_NAME_LENGTH;

/**
 * A budget entry as the client receives it: every `budget_entries` column, dates as ISO strings.
 * `userId` is the caller's own id (every read is scoped to it). `amount` is a number (B-05).
 */
export const BudgetEntryDto = z.strictObject({
  id: Uuid,
  userId: z.string(),
  category: z.string(),
  name: z.string(),
  amount: ResponseMoney,
  frequency: BudgetFrequency,
  isIncome: z.boolean(),
  isPrimaryIncome: z.boolean(),
  isEssential: z.boolean(),
  notes: z.string().nullable(),
  isDefault: z.boolean(),
  /** E34 C1: "sole" or "joint"; rows from before the columns existed read as sole. */
  ownership: AccountOwnership.default("sole"),
  /** The user's share (1-99) of a joint entry; null when sole or linked to take-home pay or an account. */
  sharePercent: BudgetSharePercent.nullable().default(null),
  /**
   * The saved fact the row is linked to, or null; rows from before the column read null. When set,
   * `amount` is a stored 0 that is never read: the engine resolves the line.
   */
  linkKind: BudgetEntryLinkKind.nullable().default(null),
  /**
   * The account a "savings" or "debt" line reads, or null (also once that account is deleted, when
   * the line reads "Not set"). Rows from before the column read null.
   */
  linkAccountId: Uuid.nullable().default(null),
  startMonth: BudgetMonth.nullable().default(null).meta({ description: START_MONTH }),
  endMonth: BudgetMonth.nullable().default(null).meta({ description: END_MONTH }),
  /** Earliest first. */
  amountChanges: z
    .array(z.strictObject({ month: BudgetMonth, amount: ResponseMoney }))
    .default([])
    .meta({ description: AMOUNT_CHANGES }),
  dueMonths: z.array(z.number().int().min(1).max(12)).default([]).meta({ description: DUE_MONTHS }),
  oneOff: z.boolean().default(false).meta({ description: ONE_OFF }),
  paymentDay: BudgetPaymentDay.nullable().default(null),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type BudgetEntryDto = z.infer<typeof BudgetEntryDto>;

/** `GET budget-entries`. */
export const BudgetEntryListResponse = z.array(BudgetEntryDto);
export type BudgetEntryListResponse = z.infer<typeof BudgetEntryListResponse>;

/** `POST budget-entries` and `PATCH budget-entries/:id`. */
export const BudgetEntryResponse = BudgetEntryDto;
export type BudgetEntryResponse = z.infer<typeof BudgetEntryResponse>;

/** `POST budget-entries/categories`: the user's custom categories after the add (lower-cased). */
export const AddBudgetCategoryResponse = z.strictObject({
  success: z.literal(true),
  categories: z.array(z.string()),
});
export type AddBudgetCategoryResponse = z.infer<typeof AddBudgetCategoryResponse>;

/** `DELETE budget-entries/:id`. */
export const DeleteBudgetEntryResponse = z.strictObject({ success: z.literal(true) });
export type DeleteBudgetEntryResponse = z.infer<typeof DeleteBudgetEntryResponse>;

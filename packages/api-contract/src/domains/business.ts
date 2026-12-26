import { z } from "zod";
import {
  Currency,
  IsoDate,
  IsoDateTime,
  Money,
  Name,
  Notes,
  PositiveMoney,
  ResponseMoney,
  Uuid,
} from "../primitives.js";

/**
 * Business (owner, 22 December 2026): what a small company pays for, kept apart from the person's
 * own money.
 *
 * - The company's money never reaches Budget, net worth, breathing room or Self Assessment, and
 *   Flump works out no tax for it and never says what can be claimed.
 * - One business a person. Amounts are in the person's own currency. A cost priced in another keeps
 *   both, with a typed rate: Flump looks no rates up.
 * - The API sends what was put in. Totals, next dates and what the business owes them come from the
 *   finance engine (`business-costs`), the same on every screen.
 * - A deadline is typed too. Flump never works one out, because a wrong one could cost a penalty.
 * - Flump never assumes that a cost was paid: a payment is there because somebody typed it.
 */

/** A ceiling that stops misuse, far above any real list. Never a plan limit. */
export const BUSINESS_COSTS_MAX = 500;

export const BusinessCostFrequency = z.enum(["monthly", "yearly", "once", "as-you-go"]);
/** `planned` has not started and `ended` has stopped. Neither counts in the totals. */
export const BusinessCostStatus = z.enum(["active", "planned", "ended"]);

/**
 * What a cost is priced at, when that is another currency. `rate` is how much of that currency one
 * unit of the person's buys (£1 is $1.30). Null when they typed what their bank charged.
 */
export const BusinessOriginalAmount = z.strictObject({
  amount: PositiveMoney,
  currency: Currency,
  rate: z.number().finite().gt(0).lt(1e9).nullable(),
});
export type BusinessOriginalAmount = z.infer<typeof BusinessOriginalAmount>;

type FieldRule<Fields> = [
  holds: (v: Fields) => boolean,
  refusal: { path: Array<string>; message: string },
];

const BusinessCostFields = z.strictObject({
  name: Name,
  paidTo: Name.nullable(),
  amount: PositiveMoney.nullable(),
  original: BusinessOriginalAmount.nullable(),
  frequency: BusinessCostFrequency,
  status: BusinessCostStatus,
  dueDate: IsoDate.nullable(),
  sharePercent: z.number().int().min(1).max(99).nullable(),
  notes: Notes.nullable(),
});

const costHasItsAmount: FieldRule<
  Pick<z.infer<typeof BusinessCostFields>, "amount" | "frequency">
> = [
  (v) => v.amount !== null || v.frequency === "as-you-go",
  { path: ["amount"], message: "is needed unless the cost is pay as you go" },
];
const originalHasAnAmount: FieldRule<
  Pick<z.infer<typeof BusinessCostFields>, "amount" | "original">
> = [
  (v) => v.original === null || v.amount !== null,
  { path: ["original"], message: "needs an amount" },
];

/** A cost as its form has it: the same fields to add one and to change one. */
export const SaveBusinessCostRequest = BusinessCostFields.refine(...costHasItsAmount).refine(
  ...originalHasAnAmount,
);
export type SaveBusinessCostRequest = z.infer<typeof SaveBusinessCostRequest>;

export const CreateBusinessCostChangeRequest = BusinessCostFields.extend({
  paidTo: BusinessCostFields.shape.paidTo.default(null),
  amount: BusinessCostFields.shape.amount.default(null),
  original: BusinessCostFields.shape.original.default(null),
  status: BusinessCostStatus.default("active"),
  dueDate: BusinessCostFields.shape.dueDate.default(null),
  sharePercent: BusinessCostFields.shape.sharePercent.default(null),
  notes: BusinessCostFields.shape.notes.default(null),
})
  .refine(...costHasItsAmount)
  .refine(...originalHasAnAmount);
export type CreateBusinessCostChangeRequest = z.infer<typeof CreateBusinessCostChangeRequest>;

export const UpdateBusinessCostChangeRequest = BusinessCostFields.partial();
export type UpdateBusinessCostChangeRequest = z.infer<typeof UpdateBusinessCostChangeRequest>;

/** A ceiling that stops misuse: decades of payments for a small company. Never a plan limit. */
export const BUSINESS_PAYMENTS_MAX = 2000;

/** Who paid: the business itself, or its owner with their own money, which it then owes them. */
export const BusinessPaidBy = z.enum(["business", "owner"]);

const BusinessPaymentFields = z.strictObject({
  costId: Uuid.nullable(),
  name: Name,
  paidTo: Name.nullable(),
  amount: PositiveMoney,
  original: BusinessOriginalAmount.nullable(),
  paidOn: IsoDate,
  paidBy: BusinessPaidBy,
  sharePercent: z.number().int().min(1).max(99).nullable(),
  repaidOn: IsoDate.nullable(),
  notes: Notes.nullable(),
});

const repaidToItsOwner: FieldRule<
  Pick<z.infer<typeof BusinessPaymentFields>, "repaidOn" | "paidBy">
> = [
  (v) => v.repaidOn === null || v.paidBy === "owner",
  { path: ["repaidOn"], message: "is only for a payment the owner made" },
];

/** A payment as its form has it: the same fields to add one and to change one. */
export const SaveBusinessPaymentRequest = BusinessPaymentFields.refine(...repaidToItsOwner);
export type SaveBusinessPaymentRequest = z.infer<typeof SaveBusinessPaymentRequest>;

export const CreateBusinessPaymentChangeRequest = BusinessPaymentFields.extend({
  costId: BusinessPaymentFields.shape.costId.default(null),
  paidTo: BusinessPaymentFields.shape.paidTo.default(null),
  original: BusinessPaymentFields.shape.original.default(null),
  sharePercent: BusinessPaymentFields.shape.sharePercent.default(null),
  repaidOn: BusinessPaymentFields.shape.repaidOn.default(null),
  notes: BusinessPaymentFields.shape.notes.default(null),
}).refine(...repaidToItsOwner);
export type CreateBusinessPaymentChangeRequest = z.infer<typeof CreateBusinessPaymentChangeRequest>;

export const UpdateBusinessPaymentChangeRequest = BusinessPaymentFields.partial();
export type UpdateBusinessPaymentChangeRequest = z.infer<typeof UpdateBusinessPaymentChangeRequest>;

/**
 * POST /business/payments/repaid: the business paid its owner back for these payments. `total` is
 * what the person was shown. When they no longer add up to it, or one is already repaid or gone,
 * nothing is changed (409).
 */
export const RepayBusinessPaymentsRequest = z.strictObject({
  paymentIds: z
    .array(Uuid)
    .min(1)
    .max(BUSINESS_PAYMENTS_MAX)
    .refine((ids) => new Set(ids).size === ids.length, "each payment once"),
  total: PositiveMoney,
  repaidOn: IsoDate,
});
export type RepayBusinessPaymentsRequest = z.infer<typeof RepayBusinessPaymentsRequest>;

/** A ceiling that stops misuse. Never a plan limit. */
export const BUSINESS_DATES_MAX = 200;

/** How often a deadline comes round. It says only which next date to suggest once it is done. */
export const BusinessDateRepeats = z.enum(["never", "monthly", "quarterly", "yearly"]);

/** A deadline as its form has it: the same fields to add one and to change one. */
export const SaveBusinessDateRequest = z.strictObject({
  name: Name,
  dueOn: IsoDate,
  repeats: BusinessDateRepeats,
  /**
   * The day it was last done. One that never comes round again is finished once this is set. One
   * that does moves on instead: the same save sets the next `dueOn`, as the person agreed it.
   */
  doneOn: IsoDate.nullable(),
  notes: Notes.nullable(),
});
export type SaveBusinessDateRequest = z.infer<typeof SaveBusinessDateRequest>;

/** A ceiling that stops misuse: decades for a small company. Never a plan limit. */
export const BUSINESS_MONEY_IN_MAX = 2000;

/** What the business sold, money its owner put in, or anything else, such as a grant or a refund. */
export const BusinessMoneyInKind = z.enum(["sales", "owner", "other"]);

/** Money the business received, as its form has it: the same fields to add one and to change one. */
export const SaveBusinessMoneyInRequest = z.strictObject({
  name: Name,
  amount: PositiveMoney,
  receivedOn: IsoDate,
  kind: BusinessMoneyInKind,
  notes: Notes.nullable(),
});
export type SaveBusinessMoneyInRequest = z.infer<typeof SaveBusinessMoneyInRequest>;

/** What the business had in the bank at the end of a day, as typed. Below zero when overdrawn. */
export const BusinessBalance = z.strictObject({ amount: Money, date: IsoDate });
export type BusinessBalance = z.infer<typeof BusinessBalance>;

/** PUT /business/balance: sets it, or takes it away. */
export const SaveBusinessBalanceRequest = z.strictObject({ balance: BusinessBalance.nullable() });
export type SaveBusinessBalanceRequest = z.infer<typeof SaveBusinessBalanceRequest>;

/** The most days a year pack covers: 18 months, as a company's first accounts can run that long. */
export const BUSINESS_YEAR_MAX_DAYS = 550;

const daysIn = ({ from, to }: { from: string; to: string }) =>
  (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;

/** GET /business/year-pack: the days the accounts cover, the first and the last included. */
export const BusinessYearPackQuery = z
  .strictObject({ from: IsoDate, to: IsoDate })
  .refine((v) => v.from <= v.to, { path: ["to"], message: "must not be before the first day" })
  .refine((v) => daysIn(v) <= BUSINESS_YEAR_MAX_DAYS, {
    path: ["to"],
    message: "must be within 18 months of the first day",
  });
export type BusinessYearPackQuery = z.infer<typeof BusinessYearPackQuery>;

/** PUT /business: names the business, or renames it. */
export const SaveBusinessRequest = z.strictObject({ name: Name });
export type SaveBusinessRequest = z.infer<typeof SaveBusinessRequest>;

export const BusinessDto = z.strictObject({
  id: Uuid,
  name: z.string(),
  /** Null until one is typed, and from a backend that had none yet. */
  balance: BusinessBalance.nullable().default(null),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type BusinessDto = z.infer<typeof BusinessDto>;

export const BusinessCostDto = z.strictObject({
  id: Uuid,
  name: z.string(),
  paidTo: z.string().nullable(),
  amount: ResponseMoney.nullable(),
  original: BusinessOriginalAmount.nullable(),
  frequency: BusinessCostFrequency,
  status: BusinessCostStatus,
  dueDate: IsoDate.nullable(),
  sharePercent: z.number().int().nullable(),
  notes: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type BusinessCostDto = z.infer<typeof BusinessCostDto>;

/** `receiptFilename` is null when the payment has no receipt. */
export const BusinessPaymentDto = z.strictObject({
  id: Uuid,
  costId: Uuid.nullable(),
  name: z.string(),
  paidTo: z.string().nullable(),
  amount: ResponseMoney,
  original: BusinessOriginalAmount.nullable(),
  paidOn: IsoDate,
  paidBy: BusinessPaidBy,
  sharePercent: z.number().int().nullable(),
  repaidOn: IsoDate.nullable(),
  notes: z.string().nullable(),
  receiptFilename: z.string().nullable(),
  receiptMimeType: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type BusinessPaymentDto = z.infer<typeof BusinessPaymentDto>;

export const BusinessDateDto = z.strictObject({
  id: Uuid,
  name: z.string(),
  dueOn: IsoDate,
  repeats: BusinessDateRepeats,
  doneOn: IsoDate.nullable(),
  notes: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type BusinessDateDto = z.infer<typeof BusinessDateDto>;

export const BusinessMoneyInDto = z.strictObject({
  id: Uuid,
  name: z.string(),
  amount: ResponseMoney,
  receivedOn: IsoDate,
  kind: BusinessMoneyInKind,
  notes: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type BusinessMoneyInDto = z.infer<typeof BusinessMoneyInDto>;

/**
 * GET /business: the business, or null before it has a name, its costs, oldest first, its payments
 * and money in, latest first, and its deadlines, soonest first.
 */
export const BusinessOverviewResponse = z.strictObject({
  business: BusinessDto.nullable(),
  costs: z.array(BusinessCostDto),
  // Empty from a backend that had costs but not payments yet.
  payments: z.array(BusinessPaymentDto).default([]),
  // And these from one that had no dates or money in yet.
  dates: z.array(BusinessDateDto).default([]),
  moneyIn: z.array(BusinessMoneyInDto).default([]),
});
export type BusinessOverviewResponse = z.infer<typeof BusinessOverviewResponse>;

export const BusinessResponse = z.strictObject({ business: BusinessDto });
export type BusinessResponse = z.infer<typeof BusinessResponse>;
export const BusinessCostResponse = z.strictObject({ cost: BusinessCostDto });
export type BusinessCostResponse = z.infer<typeof BusinessCostResponse>;
/** What a delete answers: the id of what went. */
export const BusinessCostRemovedResponse = z.strictObject({ id: Uuid });
export type BusinessCostRemovedResponse = z.infer<typeof BusinessCostRemovedResponse>;

export const BusinessPaymentResponse = z.strictObject({ payment: BusinessPaymentDto });
export type BusinessPaymentResponse = z.infer<typeof BusinessPaymentResponse>;
export const BusinessPaymentRemovedResponse = z.strictObject({ id: Uuid });
export type BusinessPaymentRemovedResponse = z.infer<typeof BusinessPaymentRemovedResponse>;
/** The payments that were marked as repaid. */
export const RepayBusinessPaymentsResponse = z.strictObject({
  payments: z.array(BusinessPaymentDto),
});
export type RepayBusinessPaymentsResponse = z.infer<typeof RepayBusinessPaymentsResponse>;

export const BusinessDateResponse = z.strictObject({ date: BusinessDateDto });
export type BusinessDateResponse = z.infer<typeof BusinessDateResponse>;
export const BusinessDateRemovedResponse = z.strictObject({ id: Uuid });
export type BusinessDateRemovedResponse = z.infer<typeof BusinessDateRemovedResponse>;

export const BusinessMoneyInResponse = z.strictObject({ moneyIn: BusinessMoneyInDto });
export type BusinessMoneyInResponse = z.infer<typeof BusinessMoneyInResponse>;
export const BusinessMoneyInRemovedResponse = z.strictObject({ id: Uuid });
export type BusinessMoneyInRemovedResponse = z.infer<typeof BusinessMoneyInRemovedResponse>;

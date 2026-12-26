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
 * - One business a person, their own or one they were invited to. Amounts are in its owner's currency. A cost priced in another keeps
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
  { path: ["repaidOn"], message: "is only for a payment somebody made with their own money" },
];

/** A payment as its form has it: the same fields to add one and to change one. */
export const SaveBusinessPaymentRequest = BusinessPaymentFields.extend({
  paidByMemberId: Uuid.nullable().optional(),
})
  .refine(...repaidToItsOwner)
  .refine((v) => !v.paidByMemberId || v.paidBy === "owner", {
    path: ["paidByMemberId"],
    message: "is only for a payment somebody made with their own money",
  });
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

export const SaveBusinessRequest = z.strictObject({
  name: Name,
  ownerName: Name.nullable().optional(),
});
export type SaveBusinessRequest = z.infer<typeof SaveBusinessRequest>;

export const BusinessDto = z.strictObject({
  id: Uuid,
  name: z.string(),
  /** Null until one is typed, and from a backend that had none yet. */
  balance: BusinessBalance.nullable().default(null),
  /** The owner's name as the others see it. Null until they type one. */
  ownerName: z.string().nullable().default(null),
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
  /** The person who paid with their own money. Null for the owner, and when the business paid. */
  paidByMemberId: Uuid.nullable().default(null),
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

/** A ceiling that stops misuse. Never a plan limit. */
export const BUSINESS_PEOPLE_MAX = 20;
/** How long an unused invitation link works. */
export const BUSINESS_INVITATION_TTL_DAYS = 7;

export const BusinessPersonRole = z.enum(["director", "bookkeeper"]);
export type BusinessPersonRole = z.infer<typeof BusinessPersonRole>;

/** Somebody in the business besides its owner. They may only be named, with no account in it. */
export const BusinessPersonDto = z.strictObject({
  id: Uuid,
  /** As typed in the business. Never read from the person's own profile. */
  name: z.string(),
  role: BusinessPersonRole,
  /** When they joined with their own account. Null while they are only a name. */
  joinedAt: IsoDateTime.nullable(),
  left: z.boolean().default(false),
  /** When their open link stops working. Only the owner is told. */
  invitedUntil: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type BusinessPersonDto = z.infer<typeof BusinessPersonDto>;

/** The caller's own place in the business. */
export const BusinessAccess = z.strictObject({
  role: z.enum(["owner", ...BusinessPersonRole.options]),
  /** Their row among the people. Null for the owner, who has none. */
  memberId: Uuid.nullable(),
});
export type BusinessAccess = z.infer<typeof BusinessAccess>;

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
  /** Everybody but the owner, by name. */
  people: z.array(BusinessPersonDto).default([]),
  /** Null with no business. */
  access: BusinessAccess.nullable().default(null),
  /** What every amount is in: the owner's currency. Null with no business. */
  currency: Currency.nullable().default(null),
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

/** POST /business/people and PATCH /business/people/:id. Only the owner. */
export const SaveBusinessPersonRequest = z.strictObject({ name: Name, role: BusinessPersonRole });
export type SaveBusinessPersonRequest = z.infer<typeof SaveBusinessPersonRequest>;
export const BusinessPersonResponse = z.strictObject({ person: BusinessPersonDto });
export type BusinessPersonResponse = z.infer<typeof BusinessPersonResponse>;

export const BusinessPersonRemovedResponse = z.strictObject({ id: Uuid, kept: z.boolean() });
export type BusinessPersonRemovedResponse = z.infer<typeof BusinessPersonRemovedResponse>;

/** A raw link token: 32 random bytes, base64url without padding (43 characters). */
export const BusinessInvitationToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** POST /business/people/:id/invitation: the only response with the raw token, shown once. */
export const CreateBusinessInvitationResponse = z.strictObject({
  token: BusinessInvitationToken,
  expiresAt: IsoDateTime,
});
export type CreateBusinessInvitationResponse = z.infer<typeof CreateBusinessInvitationResponse>;

/** POST /business/invitations/preview and /accept */
export const BusinessInvitationTokenRequest = z.strictObject({ token: BusinessInvitationToken });
export type BusinessInvitationTokenRequest = z.infer<typeof BusinessInvitationTokenRequest>;

export const BusinessInvitationPreviewResponse = z.strictObject({
  business: z.string(),
  ownerName: z.string().nullable(),
  /** The caller's name and role, as the owner typed them. */
  name: z.string(),
  role: BusinessPersonRole,
});
export type BusinessInvitationPreviewResponse = z.infer<typeof BusinessInvitationPreviewResponse>;

/** Requests that need nothing said: a new link, handing over, and leaving. */
export const BusinessEmptyRequest = z.strictObject({});
export type BusinessEmptyRequest = z.infer<typeof BusinessEmptyRequest>;

export const CloseBusinessRequest = z.strictObject({ name: Name });
export type CloseBusinessRequest = z.infer<typeof CloseBusinessRequest>;

/** Accepting or cancelling a link, handing over, leaving and closing. */
export const BusinessDoneResponse = z.strictObject({ success: z.literal(true) });
export type BusinessDoneResponse = z.infer<typeof BusinessDoneResponse>;

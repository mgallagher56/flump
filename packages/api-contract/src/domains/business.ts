import { z } from "zod";
import {
  Currency,
  IsoDate,
  IsoDateTime,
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
 * - The API sends what was put in. Totals and next dates come from the finance engine
 *   (`business-costs`), the same on every screen.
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

/** A cost as its form has it: the same fields to add one and to change one. */
export const SaveBusinessCostRequest = z
  .strictObject({
    name: Name,
    /** Who it is paid to. Null when that is not worth saying. */
    paidTo: Name.nullable(),
    /** Null only for a pay as you go cost. */
    amount: PositiveMoney.nullable(),
    original: BusinessOriginalAmount.nullable(),
    frequency: BusinessCostFrequency,
    status: BusinessCostStatus,
    /** A day it is due. A monthly or yearly cost repeats from it. */
    dueDate: IsoDate.nullable(),
    /** How much of the cost is for the business. Null when all of it is. */
    sharePercent: z.number().int().min(1).max(99).nullable(),
    notes: Notes.nullable(),
  })
  .refine((v) => v.amount !== null || v.frequency === "as-you-go", {
    path: ["amount"],
    message: "is needed unless the cost is pay as you go",
  })
  .refine((v) => v.original === null || v.amount !== null, {
    path: ["original"],
    message: "needs an amount",
  });
export type SaveBusinessCostRequest = z.infer<typeof SaveBusinessCostRequest>;

/** PUT /business: names the business, or renames it. */
export const SaveBusinessRequest = z.strictObject({ name: Name });
export type SaveBusinessRequest = z.infer<typeof SaveBusinessRequest>;

export const BusinessDto = z.strictObject({
  id: Uuid,
  name: z.string(),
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

/** GET /business: the business, or null before it has a name, and its costs, oldest first. */
export const BusinessOverviewResponse = z.strictObject({
  business: BusinessDto.nullable(),
  costs: z.array(BusinessCostDto),
});
export type BusinessOverviewResponse = z.infer<typeof BusinessOverviewResponse>;

export const BusinessResponse = z.strictObject({ business: BusinessDto });
export type BusinessResponse = z.infer<typeof BusinessResponse>;
export const BusinessCostResponse = z.strictObject({ cost: BusinessCostDto });
export type BusinessCostResponse = z.infer<typeof BusinessCostResponse>;
/** What a delete answers: the id of what went. */
export const BusinessCostRemovedResponse = z.strictObject({ id: Uuid });
export type BusinessCostRemovedResponse = z.infer<typeof BusinessCostRemovedResponse>;

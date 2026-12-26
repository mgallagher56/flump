import {
  BusinessCostFrequency,
  BusinessCostStatus,
  BusinessPaidBy,
  etagFor,
  IsoDate,
} from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { MAX_BUSINESS_PAYMENT_ROWS } from "../../types.js";
import type { McpBusinessCost, McpBusinessPayment } from "../../types.js";
import { round2, sanitiseText, withinBudget } from "./common.js";

const isoDate = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "must be YYYY-MM-DD");

const MAX_TOKENS = 40_000;
const ROW_CHAR_BUDGET = (MAX_TOKENS - 2000) * 4;
const COST_CHAR_BUDGET = ROW_CHAR_BUDGET / 2;

const original = z
  .object({ amount: z.number(), currency: z.string(), rate: z.number().nullable() })
  .nullable();

const result = z.object({
  hasBusiness: z.boolean(),
  businessName: z.string().nullable().optional(),
  costs: z.array(
    z.object({
      id: z.string(),
      version: z.string(),
      name: z.string().optional(),
      paidTo: z.string().nullable().optional(),
      amountGbp: z.number().nullable(),
      original,
      frequency: BusinessCostFrequency,
      status: BusinessCostStatus,
      dueDate: z.string().nullable(),
      sharePercent: z.number().nullable(),
    }),
  ),
  costCount: z.number(),
  costsTruncated: z.boolean(),
  payments: z.array(
    z.object({
      id: z.string(),
      version: z.string(),
      costId: z.string().nullable(),
      name: z.string().optional(),
      paidTo: z.string().nullable().optional(),
      amountGbp: z.number(),
      original,
      paidOn: z.string(),
      paidBy: z.enum([...BusinessPaidBy.options, "other_person"]),
      sharePercent: z.number().nullable(),
      repaidOn: z.string().nullable(),
      hasReceipt: z.boolean(),
    }),
  ),
  paymentCount: z.number(),
  paymentsTruncated: z.boolean(),
});

export const listBusiness = defineFlumpTool({
  name: "list_business",
  title: "Business costs and payments",
  description:
    "What the user's own company pays for, kept apart from their own money: its costs, oldest first, and the payments they have recorded for it, latest first, up to 500. fromDate and toDate narrow the payments by the day they were paid, never the costs. Counts cover everything asked for, and the truncated flags are true when fewer rows came back. Amounts are in the user's own currency, and original holds the price when it was in another. paidBy owner means the user paid with their own money, which the business owes them until repaidOn. paidBy other_person means somebody else in the business did, so it is owed to them and not to the user: who they are is never given, and that field can be changed only in Flump. A cost is not a payment: Flump never assumes that one was paid. Each row has the id and version that stage_changes takes to propose an edit or delete (kinds business_cost and business_payment). hasBusiness is false until the user has named their business in Flump. Names, and who was paid, appear only when the user has turned on personal details. Notes and receipts never do.",
  input: {
    fromDate: isoDate.optional().describe("Only payments from this day, in the form 2026-04-06"),
    toDate: isoDate.optional().describe("Only payments up to this day, in the form 2027-04-05"),
  },
  result,
  maxTokens: MAX_TOKENS,
  async handler(input, ctx) {
    for (const field of ["fromDate", "toDate"] as const) {
      if (input[field] !== undefined && !IsoDate.safeParse(input[field]).success) {
        throw new FlumpToolError("INVALID_ARGUMENT", `${field} is not a real date.`, {
          field,
          hint: "Give a day that exists, in the form 2026-04-06.",
        });
      }
    }
    if (input.fromDate && input.toDate && input.fromDate > input.toDate) {
      throw new FlumpToolError("INVALID_ARGUMENT", "fromDate is after toDate.", {
        field: "fromDate",
        hint: "Give fromDate on or before toDate.",
      });
    }
    const anonymise = ctx.token.anonymizeInstitutions;
    const key = shortIdKey(ctx.token);
    const business = await ctx.dataProvider.getBusiness(ctx.token.userId, {
      ...(input.fromDate && { fromDate: input.fromDate }),
      ...(input.toDate && { toDate: input.toDate }),
      limit: MAX_BUSINESS_PAYMENT_ROWS,
    });
    const shared = (row: McpBusinessCost | McpBusinessPayment) => ({
      version: etagFor(row.updatedAt),
      ...(!anonymise && {
        name: sanitiseText(row.name),
        paidTo: row.paidTo === null ? null : sanitiseText(row.paidTo),
      }),
      original: row.original && {
        amount: round2(row.original.amount),
        currency: row.original.currency,
        rate: row.original.rate,
      },
      sharePercent: row.sharePercent,
    });
    const costs = withinBudget(
      (business?.costs ?? []).map((cost) => ({
        id: shortId(key, "bcost", cost.id),
        ...shared(cost),
        amountGbp: cost.amount === null ? null : round2(cost.amount),
        frequency: cost.frequency,
        status: cost.status,
        dueDate: cost.dueDate,
      })),
      COST_CHAR_BUDGET,
    );
    const payments = withinBudget(
      (business?.payments ?? []).slice(0, MAX_BUSINESS_PAYMENT_ROWS).map((payment) => ({
        id: shortId(key, "bpay", payment.id),
        ...shared(payment),
        costId: payment.costId === null ? null : shortId(key, "bcost", payment.costId),
        amountGbp: round2(payment.amount),
        paidOn: payment.paidOn,
        paidBy: payment.paidBy,
        repaidOn: payment.repaidOn,
        hasReceipt: payment.hasReceipt,
      })),
      ROW_CHAR_BUDGET - JSON.stringify(costs).length,
    );
    const costCount = business?.costs.length ?? 0;
    const paymentCount = business?.paymentTotal ?? 0;
    return {
      result: {
        hasBusiness: business !== null,
        ...(!anonymise && { businessName: business && sanitiseText(business.name) }),
        costs,
        costCount,
        costsTruncated: costs.length < costCount,
        payments,
        paymentCount,
        paymentsTruncated: payments.length < paymentCount,
      },
      provenance: { costs: "business_costs", payments: "business_payments" },
      notice: MCP_NOTICE,
    };
  },
});

export { result as listBusinessResult };

import { ImportAccountDetails } from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import type { McpStageImportInput } from "../../types.js";
import {
  batchIdSchema,
  IMPORT_ACCOUNT_TYPES,
  importBatchResult,
  importMonth,
  importRef,
  MAX_IMPORT_ACCOUNTS,
  MAX_IMPORT_ROWS,
  moreSchema,
  requireImports,
  toBatchResult,
} from "./common.js";

const { shape } = ImportAccountDetails;

const twoDecimals = (v: number) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6;
const money = z
  .number()
  .finite()
  .refine((v) => Math.abs(v) < 1e10, "must be below 10 billion")
  .refine(twoDecimals, "at most 2 decimal places");

/**
 * Stages accounts and month-end balances for the user to review in Flump (E17 re-plan PR D). It
 * never commits: the server stores an import batch and touches no live data. The result carries
 * refs and counts only; account names are passed through to the server as data and never echoed.
 */
export const stageImport = defineFlumpTool({
  name: "stage_import",
  title: "Stage an import for review",
  description:
    "Stages the user's own account list and month-end balances (for example mapped from a spreadsheet) as an import batch for the user to review in Flump. Nothing is saved to their Flump data: the user opens reviewUrl, matches each ref to a new or existing account and commits there. Send large sheets in chunks: the first call returns batchId, pass it on later calls, with more: true on every call but the last; give each call its own idempotencyKey (resending the same key returns the same batch without adding rows). Leave out months after the current month and, on a bank-connected account, past months from the bank's first one on (they are not saved). A batch can also hold changes to other records: send them to stage_changes with this batchId, so the user reviews everything once. Rows the server refuses come back in validationErrors as ref, month and code. Up to 5,000 rows, changes included, and 200 accounts per batch, 3 open batches and 30 calls an hour.",
  input: {
    batchId: batchIdSchema
      .optional()
      .describe("Append to this open batch (from an earlier call); omit to start a new batch"),
    idempotencyKey: z
      .string()
      .regex(/^[A-Za-z0-9_.:-]{8,128}$/, "must be 8-128 of A-Z a-z 0-9 _ . : -")
      .describe("A new random key per chunk; resend the same key only to retry that chunk"),
    more: moreSchema,
    accounts: z
      .array(
        z.object({
          ref: importRef.describe("Your own short id for this account, such as acc1"),
          name: z.string().trim().min(1).max(120).describe("The account's name as in the sheet"),
          type: z.enum(IMPORT_ACCOUNT_TYPES),
          details: z
            .object({
              accountSubtype: shape.accountSubtype.describe(
                "The kind of account, where the type has kinds: savings easy_access, notice, regular_saver, fixed_term, general_savings, cash_isa, lifetime_isa or junior_isa; investment stocks_and_shares_isa, general_investment or junior_isa; mortgage residential_mortgage or btl_mortgage; property home or rental; loan car_finance, buy_now_pay_later or other_loan",
              ),
              childMoney: shape.childMoney.describe(
                "True on a savings or investment account that is a child's money. A junior_isa always is",
              ),
              heldBefore: shape.heldBefore.describe(
                "Whether the user already had it before adding it to Flump. False for new money, such as a bonus, so their net worth goes up by it. Left out, Flump takes it as already theirs when it brings one month, and reads it from the months when it brings more",
              ),
              ownership: shape.ownership.describe("sole when left out. ISAs and pensions are sole"),
              sharePercent: shape.sharePercent.describe(
                "The user's share of a joint account. Send balances for the whole account",
              ),
              studentLoanPlan: shape.studentLoanPlan.describe(
                "Student loans only. Ask when the user has not said which plan it is",
              ),
              interestRate: shape.interestRate.describe("4.5 means 4.5%"),
              monthlyContribution: shape.monthlyContribution.describe(
                "Paid in each month, or paid off a debt",
              ),
              termMonths: shape.termMonths,
              fixedRateEndDate: shape.fixedRateEndDate.describe(
                "A mortgage's fixed rate, as YYYY-MM-DD",
              ),
              repaymentType: shape.repaymentType.describe("Mortgages only"),
              ratePeriods: shape.ratePeriods.describe(
                "Mortgages only: the rates it charged between dates, as YYYY-MM-DD, both days included, no two sharing a day",
              ),
              propertyRef: shape.propertyRef.describe(
                "Mortgages only: the ref of the property account it is on, in this chunk or an earlier one",
              ),
              creditLimit: shape.creditLimit.describe(
                "Credit cards, or a current account's arranged overdraft",
              ),
              promoZeroPercentUntil: shape.promoZeroPercentUntil.describe(
                "The day a card's 0% rate ends, as YYYY-MM-DD. Credit cards only",
              ),
            })
            .optional(),
        }),
      )
      .max(MAX_IMPORT_ACCOUNTS)
      .describe(
        "Accounts in this chunk; a balance must name an account staged in this or an earlier chunk",
      ),
    balances: z
      .array(
        z.object({
          accountRef: importRef,
          month: importMonth.describe("YYYY-MM, not after the current month"),
          value: money.describe(
            "The month-end balance as in the sheet, in the user's own currency",
          ),
        }),
      )
      .max(MAX_IMPORT_ROWS),
  },
  result: importBatchResult,
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  async handler(input, ctx) {
    const imports = requireImports(ctx);
    // Copy listed fields only, so nothing unexpected reaches the backend.
    const payload: McpStageImportInput = {
      ...(input.batchId && { batchId: input.batchId }),
      idempotencyKey: input.idempotencyKey,
      ...(input.more !== undefined && { more: input.more }),
      accounts: input.accounts.map((a) => ({
        ref: a.ref,
        name: a.name,
        type: a.type,
        ...(a.details && { details: { ...a.details } }),
      })),
      balances: input.balances.map((b) => ({
        accountRef: b.accountRef,
        month: b.month,
        value: b.value,
      })),
    };
    const batch = await imports.stageImport(ctx.token, payload);
    return {
      result: toBatchResult(batch),
      provenance: { batch: "import_batches" },
      notice: MCP_NOTICE,
    };
  },
});

import { MCP_NOTICE, selectTaxAllowances } from "@flump/finance-engine";
import type { IncomeAllowanceUse, TaxEstimateMissingFact } from "@flump/finance-engine";
import { z } from "zod";
import { dataSetOn, notSharedMissing } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import { refusalMissing } from "./common.js";
import type { Missing } from "./common.js";

const incomeAllowance = z.object({
  status: z.enum(["known", "no_records", "not_known"]),
  allowanceGbp: z.number().nullable(),
  usedGbp: z.number().nullable(),
  aboveGbp: z.number().nullable(),
  recordedGbp: z.number().nullable(),
});

const result = z.object({
  taxYear: z.string(),
  isa: z.object({
    allowanceGbp: z.number(),
    usedGbp: z.number().nullable(),
    paidInGbp: z.number().nullable(),
    closedThisTaxYear: z.boolean(),
  }),
  savingsInterest: incomeAllowance,
  dividends: incomeAllowance,
  capitalGainsExemptGbp: z.number().nullable(),
  notes: z.array(z.string()),
});

const NOTHING = { allowanceGbp: null, usedGbp: null, aboveGbp: null, recordedGbp: null };

const NO_ISA_SAVING: Missing = {
  field: "isa.usedGbp",
  why: "No regular monthly saving is set on an adult ISA, so Flump does not know what was paid in.",
  askUser: "Do you pay into an ISA each month, and how much?",
};

const ISA_CLOSED: Missing = {
  field: "isa.usedGbp",
  why: "An ISA was closed this tax year, so what was paid in is not known.",
  askUser: "How much have you paid into ISAs since 6 April, including the one you closed?",
};

const NO_RECORDS: Omit<Missing, "field"> = {
  why: "No income of this kind is recorded for this tax year.",
  askUser: "Have you had any savings interest or dividends this tax year?",
};

const SAVED_FACT: Record<TaxEstimateMissingFact, Omit<Missing, "field">> = {
  annualSalary: {
    why: "No salary is saved, and these allowances depend on total income.",
    askUser: "What is your yearly salary before tax?",
  },
  selfEmploymentRecords: {
    why: "No self-employed income is recorded for this tax year, and these allowances depend on total income.",
    askUser: "What have you earned from self-employment this tax year?",
  },
  untaxedIncomeRecords: {
    why: "Income other than a salary is not recorded for this tax year, and these allowances depend on total income.",
    askUser: "What other income have you had this tax year?",
  },
};

function allowanceOf(use: IncomeAllowanceUse): z.infer<typeof incomeAllowance> {
  if (use.status === "known") {
    return {
      status: "known",
      allowanceGbp: use.allowance,
      usedGbp: use.used,
      aboveGbp: use.above,
      recordedGbp: use.parts.recorded,
    };
  }
  return { status: use.status === "noRecords" ? "no_records" : "not_known", ...NOTHING };
}

function missingOf(field: string, use: IncomeAllowanceUse): Array<Missing> {
  if (use.status === "refused") {
    return [refusalMissing(field, use.notice)];
  }
  if (use.status === "noRecords") {
    return [{ field, ...NO_RECORDS }];
  }
  return use.status === "missing"
    ? use.missing.map((fact) => ({ field, ...SAVED_FACT[fact] }))
    : [];
}

export const getTaxAllowances = defineFlumpTool({
  name: "get_tax_allowances",
  title: "Tax allowances used",
  description:
    "How much of this tax year's ISA allowance, Personal Savings Allowance and dividend allowance the user's saved figures use, as the Savings page shows it. The ISA figure is worked out from the monthly saving on their adult ISAs since 6 April, and is null when none has one or when an ISA was closed this tax year. Interest and dividends come from the Self Assessment records for the whole tax year, and are not_known, with a reason in missing[], when a fact they need is not saved or not shared. Pension annual allowance and capital gains made are not worked out: capitalGainsExemptGbp is only the year's exempt amount. These are facts about what is recorded, never a suggestion to use an allowance.",
  input: {},
  result,
  maxTokens: 1000,
  async handler(_input, ctx) {
    const { userId, anonymizeInstitutions } = ctx.token;
    const [raw, facts] = await Promise.all([
      ctx.dataProvider.getUserFinancialData(userId, { anonymizeInstitutions }),
      ctx.dataProvider.getProfileFacts(userId),
    ]);
    const allowances = selectTaxAllowances({
      accounts: raw.accounts ?? [],
      closedAccounts: raw.closedAccounts ?? [],
      facts,
      records: raw.taxRecords ?? [],
      today: new Date(),
    });
    const { taxYear, isa, capitalGainsExemptAmount } = allowances;
    const offSets = (["selfAssessment", "profile"] as const).filter((set) => !dataSetOn(ctx, set));
    const shown = (use: IncomeAllowanceUse) =>
      offSets.length > 0 ? { status: "not_known" as const, ...NOTHING } : allowanceOf(use);
    const missing = [
      ...(isa.used === null ? [isa.closedThisTaxYear ? ISA_CLOSED : NO_ISA_SAVING] : []),
      ...(offSets.length > 0
        ? offSets.map((set) => notSharedMissing(set, "savingsInterest,dividends"))
        : [
            ...missingOf("savingsInterest", allowances.savingsInterest),
            ...missingOf("dividends", allowances.dividends),
          ]),
    ];
    return {
      result: {
        taxYear,
        isa: {
          allowanceGbp: isa.allowance,
          usedGbp: isa.used,
          paidInGbp: isa.paidIn,
          closedThisTaxYear: isa.closedThisTaxYear,
        },
        savingsInterest: shown(allowances.savingsInterest),
        dividends: shown(allowances.dividends),
        capitalGainsExemptGbp: capitalGainsExemptAmount,
        notes: [
          "The ISA figure is to date. Interest and dividends cover the whole tax year, so a monthly record counts every month to 5 April.",
          "Interest or dividends that the Personal Allowance or the starting rate for savings covers do not use these allowances.",
        ],
      },
      provenance: {
        isa: "account_monthly_saving",
        savingsInterest: "tax_records",
        dividends: "tax_records",
      },
      missing,
      notice: MCP_NOTICE,
    };
  },
});

export { result as getTaxAllowancesResult };

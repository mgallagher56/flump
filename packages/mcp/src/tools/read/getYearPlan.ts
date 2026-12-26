import {
  anonymousBudgetEntryLabels,
  getUkCalendarDate,
  isFigureKnown,
  MCP_NOTICE,
  selectMoneyInOut,
  selectSavingsTotals,
  selectYearPlan,
  yearPlanFromMonth,
} from "@flump/finance-engine";
import type { YearPlanFigures, YearPlanLine } from "@flump/finance-engine";
import { z } from "zod";
import { dataSetOn, notSharedMissing } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import {
  budgetCategoryLabeller,
  budgetWithoutUnshared,
  loadReadModel,
  missingIncome,
  missingLinkedLines,
  round2,
  sanitiseText,
} from "./common.js";
import type { Missing } from "./common.js";

const figures = z.object({
  moneyInGbp: z.number().nullable(),
  goingOutGbp: z.number().nullable(),
  savedGbp: z.number().nullable(),
  leftOverGbp: z.number().nullable(),
});

const line = z.object({
  budgetEntryId: z.string().nullable(),
  name: z.string(),
  category: z.string(),
  kind: z.enum(["in", "out", "saved"]),
  amountGbp: z.number(),
});

const result = z.object({
  fromMonth: z.string(),
  toMonth: z.string(),
  months: z.array(
    figures.extend({
      month: z.string(),
      timing: z.enum(["past", "current", "ahead"]),
      billsDue: z.array(line),
      short: z
        .object({
          byGbp: z.number(),
          fromEarlierMonthsGbp: z.number().nullable(),
          fromSavingsGbp: z.number().nullable(),
          notCoveredGbp: z.number().nullable(),
        })
        .nullable(),
    }),
  ),
  shortMonths: z.number().nullable(),
  year: figures,
  ending: z
    .object({
      fromMonth: z.string(),
      toMonth: z.string(),
      setAsideGbp: z.number().nullable(),
      leftOverGbp: z.number().nullable(),
      shortMonthsNeedGbp: z.number().nullable(),
    })
    .nullable(),
  goingOutByCategory: z
    .array(z.object({ category: z.string(), yearGbp: z.number(), sharePct: z.number().nullable() }))
    .optional(),
  lines: z.array(line).optional(),
  notes: z.array(z.string()),
});

export const getYearPlan = defineFlumpTool({
  name: "get_year_plan",
  title: "Year plan",
  description:
    "The user's budget over twelve months, as the Year plan page shows it: money in, going out, saved and left over in each month, the yearly and one-off bills due in it, the months where more goes out than comes in and what covers them, and the year's totals. It starts at the month the user chose, or this month, and yearsAhead 1 gives the year after. bills spread counts a yearly bill as a monthly share in place of in full when due. Past months are worked out from today's budget, because Flump keeps no budget history. It is the saved budget carried forward, not a forecast of pay or prices. A figure that needs something not saved or not shared is null, with the reason in missing[]. Detailed format lists each line's total for the year. budgetEntryId is the line's id in list_budget_entries, or null for one Flump works out.",
  input: {
    yearsAhead: z
      .number()
      .int()
      .min(0)
      .max(1)
      .default(0)
      .describe("0 for this year (default), 1 for the year after"),
    bills: z
      .enum(["landing", "spread"])
      .default("landing")
      .describe("Yearly and one-off bills in the month they are due (default), or spread evenly"),
  },
  result,
  maxTokens: 6000,
  async handler(input, ctx, { responseFormat }) {
    const [m, choices] = await Promise.all([
      loadReadModel(ctx),
      ctx.dataProvider.getYearPlanChoices(ctx.token.userId),
    ]);
    const everyMonth = m.picture.budgetRowsEveryMonth;
    const shared = budgetWithoutUnshared(ctx, { ...m.picture, budgetRows: everyMonth });
    const isPartHidden = shared.offSets.length > 0;
    const savings = selectSavingsTotals(m.snapshot);
    const thisMonth = getUkCalendarDate(new Date()).slice(0, 7);
    const plan = selectYearPlan({
      lines: shared.rows,
      thisMonth,
      fromMonth: yearPlanFromMonth(choices.startMonth, thisMonth, input.yearsAhead),
      bills: input.bills,
      savings: dataSetOn(ctx, "accounts") && savings.accountCount > 0 ? savings.balance : null,
      ...(isPartHidden && { hasIncome: false }),
    });

    const hasMoneyIn = shared.rows.some((row) => row.isIncome && row.amount > 0);
    const isSavedHidden = shared.hiddenGroups.has("savings");
    const isOutHidden = [...shared.hiddenGroups].some((group) => group !== "savings");
    const shown = (f: YearPlanFigures | null) => ({
      moneyInGbp: f && !shared.incomeHidden && hasMoneyIn ? f.income : null,
      goingOutGbp: f && !isOutHidden ? f.goingOut : null,
      savedGbp: f && !isSavedHidden ? f.saved : null,
      leftOverGbp: f?.leftOver ?? null,
    });

    const categoryLabel = budgetCategoryLabeller(m.anonymise);
    const generic = m.anonymise ? anonymousBudgetEntryLabels(shared.rows) : null;
    const labels = new Map(
      shared.rows.map((row, i) => [
        row.id,
        {
          name: generic ? (generic[i] ?? "Entry") : sanitiseText(row.name),
          category: categoryLabel(row.category),
        },
      ]),
    );
    const key = shortIdKey(ctx.token);
    const savedIds = new Set((m.raw.budgetEntries ?? []).map(({ id }) => id));
    const savedIdOf = new Map(shared.rows.map((row) => [row.id, row.linkedRowId ?? row.id]));
    const lineOf = ({ id, kind, amount }: YearPlanLine) => ({
      budgetEntryId: savedIds.has(savedIdOf.get(id) ?? id)
        ? shortId(key, "bud", savedIdOf.get(id) ?? id)
        : null,
      name: labels.get(id)?.name ?? "Entry",
      category: labels.get(id)?.category ?? "other",
      kind,
      amountGbp: round2(amount),
    });

    const totals = isFigureKnown(plan.totals) ? plan.totals.value : null;
    const inOut = selectMoneyInOut(plan);
    const ending = plan.ending && isFigureKnown(plan.ending) ? plan.ending.value : null;
    const notSet = missingLinkedLines(shared.rows, m.picture.takeHome);
    const missing: Array<Missing> = [
      ...(everyMonth.length === 0
        ? [
            {
              field: "months",
              why: "No budget entries are recorded.",
              askUser: "What are your main monthly outgoings, such as rent or mortgage and food?",
            },
          ]
        : []),
      ...notSet,
      ...shared.offSets.map((set) => notSharedMissing(set, "months,year,ending")),
      ...(plan.shortMonths > 0 && !dataSetOn(ctx, "accounts")
        ? [notSharedMissing("accounts", "months.short.fromSavingsGbp,months.short.notCoveredGbp")]
        : []),
      ...(everyMonth.length > 0 && !hasMoneyIn && !shared.incomeHidden && notSet.length === 0
        ? [missingIncome(m.picture)]
        : []),
    ];

    return {
      result: {
        fromMonth: plan.months[0]?.month ?? thisMonth,
        toMonth: plan.months.at(-1)?.month ?? thisMonth,
        months: plan.months.map((month) => ({
          month: month.month,
          timing: month.timing,
          ...shown(isFigureKnown(month.figures) ? month.figures.value : null),
          billsDue: month.lines.filter((due) => due.lands).map(lineOf),
          short: month.short && {
            byGbp: month.short.amount,
            fromEarlierMonthsGbp: month.short.fromEarlierMonths,
            fromSavingsGbp: month.short.fromSavings,
            notCoveredGbp: month.short.beyondSavings,
          },
        })),
        shortMonths: plan.hasIncome && totals ? plan.shortMonths : null,
        year: shown(totals),
        ending: ending && {
          fromMonth: ending.from,
          toMonth: ending.to,
          setAsideGbp: isSavedHidden ? null : ending.setAside,
          leftOverGbp: ending.leftOver,
          shortMonthsNeedGbp: ending.needed,
        },
        ...(choices.moneyInOut &&
          !isOutHidden &&
          isFigureKnown(inOut) && {
            goingOutByCategory: inOut.value.groups.map((group) => ({
              category: categoryLabel(group.category),
              yearGbp: group.total,
              sharePct: totals && totals.goingOut > 0 ? pctOf(group.total, totals.goingOut) : null,
            })),
          }),
        ...(responseFormat === "detailed" && { lines: plan.lines.map(lineOf) }),
        notes: [
          "Worked out from the budget as it is saved today. It does not guess at pay rises or prices.",
          "ending runs from next month to the last month of the plan.",
        ],
      },
      provenance: { months: "budget_entries", year: "budget_entries" },
      missing,
      notice: MCP_NOTICE,
    };
  },
});

const pctOf = (part: number, whole: number) => Math.round((part / whole) * 1000) / 10;

export { result as getYearPlanResult };

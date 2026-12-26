import {
  DEFAULT_NET_WORTH_BASIS,
  getUkCalendarDate,
  holdPendingMonth,
  MCP_NOTICE,
  PortfolioSnapshot,
  resolveNetWorthScope,
  selectSavedNetWorthSeries,
  selectYearHistory,
  selectYearSummaries,
  withClosedAccounts,
} from "@flump/finance-engine";
import type { YearSummary } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { CHILD_SAVINGS_NOTE, indexAccounts, NET_WORTH_LEFT_OUT_VALUES, round2 } from "./common.js";

const summary = z.object({
  year: z.number(),
  isCurrent: z.boolean(),
  lastRecordedMonth: z.string(),
  netWorthGbp: z.number(),
  comparedWithMonth: z.string().nullable(),
  changeGbp: z.number().nullable(),
});

const result = z.object({
  years: z.array(summary),
  year: summary.nullable(),
  accounts: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      isLiability: z.boolean(),
      startGbp: z.number().nullable(),
      endGbp: z.number(),
      effectOnNetWorthGbp: z.number(),
      carriedForward: z.boolean(),
      addedLater: z.boolean(),
    }),
  ),
  netWorthLeavesOut: z.array(z.enum(NET_WORTH_LEFT_OUT_VALUES)),
  notes: z.array(z.string()),
});

const summaryOf = ({ year, isCurrent, month, netWorth, comparison }: YearSummary) => ({
  year,
  isCurrent,
  lastRecordedMonth: month,
  netWorthGbp: round2(netWorth),
  comparedWithMonth: comparison?.previousMonth.key ?? null,
  changeGbp: comparison?.netWorthChange ?? null,
});

export const getYearHistory = defineFlumpTool({
  name: "get_year_history",
  title: "Your year",
  description:
    "Net worth one calendar year at a time, as the Your year page shows it: each year with a recorded month, its last recorded net worth and the change over it, then every account in one year with its balance at the start and end. year picks that year, else the latest. A year is compared from the last month recorded before it, and the first from its own first recorded month. changeGbp is null when a first year has one recorded month. Debts are the amount owed as a positive number, and effectOnNetWorthGbp says how each change moved net worth. carriedForward means no balance was recorded in the year's last month, so an earlier one is used. addedLater means the money was already held but was first recorded after that year, so the later balance is used. Net worth follows the user's choices of what counts, and netWorthLeavesOut says what it leaves out. For single months or another range, use get_balance_history.",
  input: {
    year: z.number().int().min(1900).max(2199).optional().describe("The calendar year, as 2026"),
  },
  result,
  maxTokens: 12_000,
  async handler(input, ctx) {
    const { userId, anonymizeInstitutions } = ctx.token;
    const [raw, checkIns] = await Promise.all([
      ctx.dataProvider.getUserFinancialData(userId, { anonymizeInstitutions }),
      ctx.dataProvider.getCheckIns(userId, { limit: 1 }),
    ]);
    const basis = raw.netWorthBasis ?? { ...DEFAULT_NET_WORTH_BASIS };
    const currentMonth = getUkCalendarDate(new Date()).slice(0, 7);
    const accounts = withClosedAccounts({
      accounts: raw.accounts ?? [],
      closedAccounts: raw.closedAccounts ?? [],
    });
    const details = raw.accountDetails ?? [];
    const { leftOut } = resolveNetWorthScope(accounts, basis);
    const series = holdPendingMonth(
      selectSavedNetWorthSeries(accounts, details, currentMonth, basis),
      {
        accounts,
        details,
        currentMonth,
        checkedIn: checkIns.some((c) => c.month === currentMonth && c.completedAt !== null),
      },
    );
    const years = selectYearSummaries(series, currentMonth, leftOut);
    if (input.year !== undefined && !years.some(({ year }) => year === input.year)) {
      throw new FlumpToolError("NOT_FOUND", "No balance is recorded in that year.", {
        field: "year",
        hint: "Leave year out to see the years that have recorded balances.",
      });
    }
    const chosen = input.year ?? years.at(-1)?.year;
    const history =
      chosen === undefined ? null : selectYearHistory(series, accounts, years, chosen);
    const index = indexAccounts(ctx, new PortfolioSnapshot(accounts, []).getResolvedAccounts());
    const byId = new Map(index.accounts.map((a) => [a.id.toLowerCase(), a]));
    return {
      result: {
        years: years.map(summaryOf),
        year: history && summaryOf(history.summary),
        accounts: (history?.accounts ?? []).flatMap((row) => {
          const account = byId.get(row.accountId.toLowerCase());
          return account
            ? [
                {
                  id: index.idOf("acc", account.id),
                  label: index.labelOf(account),
                  isLiability: row.isLiability,
                  startGbp: row.previous === null ? null : round2(row.previous),
                  endGbp: round2(row.current),
                  effectOnNetWorthGbp: round2(row.effect),
                  carriedForward: row.carried && !row.addedLater,
                  addedLater: row.addedLater === true,
                },
              ]
            : [];
        }),
        netWorthLeavesOut: leftOut,
        notes: leftOut.includes("childSavings") ? [CHILD_SAVINGS_NOTE] : [],
      },
      provenance: { years: "account_details", accounts: "account_details" },
      missing:
        years.length === 0
          ? [
              {
                field: "years",
                why: "No month-end balance is recorded yet.",
                askUser: "Would you like to add your account balances in Flump?",
              },
            ]
          : [],
      notice: MCP_NOTICE,
    };
  },
});

export { result as getYearHistoryResult };

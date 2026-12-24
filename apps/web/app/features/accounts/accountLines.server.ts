import { usesUkRules } from "@flump/api-contract";
import { accountLineWords, overdrawnNote } from "@flump/copy/accountLines";
import {
  selectAccountLines,
  selectMortgageLines,
  withClosedAccounts,
  workplacePensionMonthly,
} from "@flump/finance-engine";
import type {
  AccountDetailInput,
  AccountLine,
  AccountLines,
  DebtItem,
  HomeCardLineKey,
  RawAccount,
  UserProfileData,
} from "@flump/finance-engine";
import type {
  AccountLineChartData,
  AccountLineChartRanges,
  PlotPoint,
} from "~/components/charts/AccountLineChart/AccountLineChart";
import { londonMonth } from "~/utils/londonMonth";

interface LineRows {
  accounts: ReadonlyArray<RawAccount>;
  closedAccounts: ReadonlyArray<RawAccount>;
  accountDetails: ReadonlyArray<AccountDetailInput>;
  userProfile?: Partial<UserProfileData> | null;
  /** The debts behind the debt-free date, or none when there is no date. */
  debts?: ReadonlyArray<DebtItem>;
  /** Overdrawn current accounts, which Cards and loans counts and its line does not. */
  overdrawn?: number;
}

const percent = (fraction: number): number => Math.round(fraction * 10_000) / 100;
const place = (p: { x: number; y: number }): PlotPoint => [percent(p.x), percent(1 - p.y)];

function chartData(
  key: HomeCardLineKey,
  line: AccountLine,
  note: string | null,
): AccountLineChartData {
  const { title, estimate, summary, notes, amounts, months, rows } = accountLineWords(key, line);
  return {
    title,
    summary: estimate ?? summary,
    notes: note ? [...notes, note] : notes,
    rows,
    amounts: amounts.map((a) => ({ ...a, x: percent(a.x), y: percent(1 - a.y) })),
    months: months.map((m) => ({ ...m, x: percent(m.x) })),
    recorded: line.recorded.map(place),
    carried: line.carried,
    ahead: (line.estimate ?? []).map(place),
  };
}

const ranges = (
  key: HomeCardLineKey,
  lines: AccountLines | null,
  note: string | null = null,
): AccountLineChartRanges | null =>
  lines
    ? {
        year: chartData(key, lines.year, note),
        all: lines.all ? chartData(key, lines.all, note) : null,
      }
    : null;

/** One page's line in words and places, so neither the rows nor the sums reach its script. */
export function accountLineChart(
  key: "savings" | "debt" | "pension",
  { accounts, closedAccounts, accountDetails, userProfile, debts = [], overdrawn = 0 }: LineRows,
): AccountLineChartRanges | null {
  const asOf = new Date();
  return ranges(
    key,
    selectAccountLines(key, {
      accounts: withClosedAccounts({ accounts, closedAccounts }),
      details: accountDetails,
      currentMonth: londonMonth(asOf),
      debts,
      asOf,
      workplacePensionMonthly:
        key === "pension" && usesUkRules(userProfile?.country)
          ? workplacePensionMonthly(userProfile, asOf)
          : 0,
    }),
    overdrawnNote(overdrawn),
  );
}

/** Each mortgage's own line, by account id. */
export function mortgageLineCharts({
  accounts,
  accountDetails,
}: Pick<LineRows, "accounts" | "accountDetails">): Record<string, AccountLineChartRanges> {
  const asOf = new Date();
  const input = { accounts, details: accountDetails, currentMonth: londonMonth(asOf), asOf };
  return Object.fromEntries(
    accounts.flatMap(({ id }) => {
      const line = id ? ranges("mortgage", selectMortgageLines(String(id), input)) : null;
      return line ? [[String(id), line]] : [];
    }),
  );
}

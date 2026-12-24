import { selectAccountLines } from "@flump/finance-engine/accounts";
import type { AccountLines, HomeCardLineKey } from "@flump/finance-engine/accounts";
import type { AccountLineChartProps } from "./AccountLineChart";

const ASK = { currentMonth: "2026-12", asOf: new Date("2026-12-15T12:00:00Z") } as const;

/** `count` months ending in November 2026, `step` apart and ending at `last`. */
const months = (count: number, last: number, step: number) =>
  Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(2026, 10 - (count - 1 - i), 1));
    return {
      accountId: "a",
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      value: last - (count - 1 - i) * step,
    };
  });

function lines(
  key: HomeCardLineKey,
  account: { type: string; balance: number; interestRate?: number; monthlyContribution?: number },
  details: ReturnType<typeof months>,
): AccountLines {
  const drawn = selectAccountLines(key, {
    ...ASK,
    accounts: [{ id: "a", ...account }],
    details,
    debts: [],
    workplacePensionMonthly: 0,
  });
  if (!drawn) {
    throw new Error(`No ${key} line to draw`);
  }
  return drawn;
}

const SAVINGS = { type: "Savings", balance: 12_000, interestRate: 4, monthlyContribution: 200 };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const accountLineChartStates = {
  /** £9,600 in December 2025, £200 more each month, to £12,000 now. */
  savings: { domain: "savings", lines: lines("savings", SAVINGS, months(11, 11_800, 200)) },
  /** Five check-ins, so now is near the first month. */
  fewMonths: { domain: "savings", lines: lines("savings", SAVINGS, months(5, 11_800, 200)) },
  /** Thirty recorded months, so a year or all of them. */
  allMonths: { domain: "savings", lines: lines("savings", SAVINGS, months(30, 11_800, 200)) },
  /** Nothing recorded yet: the estimate alone. */
  estimateOnly: { domain: "savings", lines: lines("savings", SAVINGS, []) },
  /** No debt-free date, so no estimate. */
  debt: {
    domain: "debt",
    lines: lines("debt", { type: "Credit Card", balance: -3200 }, months(6, -3400, 200)),
  },
  mortgage: {
    domain: "mortgage",
    lines: lines(
      "mortgage",
      { type: "Mortgage", balance: -186_000, interestRate: 4.5, monthlyContribution: 1100 },
      months(11, -186_400, 400),
    ),
  },
} satisfies Record<string, AccountLineChartProps>;

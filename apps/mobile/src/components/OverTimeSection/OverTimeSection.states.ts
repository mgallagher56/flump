import type { NetWorthPoint } from "@flump/finance-engine/accounts";
import { selectDebtsOverTime, selectHoldingsOverTime } from "@flump/finance-engine/net-worth";
import { debtsSection, holdingsSection } from "../../features/accounts/holdingsChart";
import type { OverTimeSectionProps } from "./OverTimeSection";

const ACCOUNTS = [
  { id: "cash", type: "Current" },
  { id: "isa", type: "Saving" },
  { id: "card", type: "Credit Card" },
];

/** Three months: a cash and an ISA balance, a card owed; October carried forward. */
function point(month: string, cash: number, isa: number, card: number, carried = false) {
  return {
    month,
    netWorth: cash + isa - card,
    totalAssets: cash + isa,
    totalLiabilities: card,
    addedAccountIds: [],
    allCarried: carried,
    accounts: [
      { accountId: "cash", value: cash, isLiability: false, carried },
      { accountId: "isa", value: isa, isLiability: false, carried },
      { accountId: "card", value: card, isLiability: true, carried },
    ],
  } satisfies NetWorthPoint;
}

const SERIES = [
  point("2026-09", 1000, 3000, 900),
  point("2026-10", 1000, 3000, 900, true),
  point("2026-11", 1500, 3500, 600),
];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const overTimeSectionStates = {
  holdings: holdingsSection(selectHoldingsOverTime(SERIES, ACCOUNTS), "2026-11"),
  debts: debtsSection(selectDebtsOverTime(SERIES, ACCOUNTS), "2026-11"),
} satisfies Record<string, OverTimeSectionProps>;

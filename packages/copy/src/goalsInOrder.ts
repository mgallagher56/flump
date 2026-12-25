import { GOAL_ORDER_LIMIT } from "@flump/api-contract";
import type {
  GoalOrderBlock,
  GoalOrderChange,
  GoalOrderEntry,
  GoalOrderFacts,
  GoalOrderMove,
  GoalOrderRow,
  GoalOrderTime,
} from "@flump/finance-engine/goals-in-order";
import { formatGoalMonth, goalDateMonth } from "@flump/finance-engine/savings";
import { formatCurrency } from "@flump/format";
import { PROMO_REVERT_ASSUMED_LINE } from "./debt.js";
import { YEAR_PLAN } from "./yearPlan.js";

export const GOALS_IN_ORDER = {
  loading: "Loading your goals",
  noneLeft: "Your budget leaves nothing each month, so each one is shown at what you pay now.",
  noneTitle: "You have no goals or debts to line up",
  none: "Add an amount to a savings goal, or add a card or loan, and it shows here.",
  toSavings: "Go to Savings",
  toDebt: "Go to Cards and loans",
  yourOrder: "Your order",
  thisOrder: "This order",
  notKept: "This order is not saved yet.",
  empty: "Your order is empty. Add a goal or debt to give it a place.",
  others: "Not in your order",
  add: "Add to the order",
  takeOut: "Take out of the order",
  keep: "Keep this order",
  keeping: "Saving",
  back: "Back to your order",
  kept: "Your order is saved.",
  saveFailed: "We could not save your order. Try again.",
  offline: "You can try an order offline. Keeping it needs a connection.",
  full: `Your order can hold up to ${GOAL_ORDER_LIMIT}.`,
  linkEntry: "Link a budget entry",
  toBudget: "Go to Budget",
  inThisOrder: "In this order",
  inSavedOrder: "In your saved order",
  now: "At what you pay now",
  ownDate: "Your own date",
  noEstimate: "No estimate",
  noRate: "Rate not set",
  sameMonth: "Same month",
  howTitle: "How this is worked out",
  how: [
    "What is left is this month's left over figure from Budget, and it is taken to stay the same each month.",
    "Each goal or debt keeps what you already pay into it. That money is already in your budget, so only what is left is added on top.",
    "All of what is left goes to the first one you have not reached. Anything it does not need goes to the next one in the same month.",
    "When a debt is paid off, its own payment does not move to the next one.",
    "Debts use the rate you saved and any 0% deal.",
    "Goals use the rate and balance of their account. A rate that is not set counts as 0%.",
    "A joint account counts in full. What is left is yours alone.",
  ],
  guidance: "Guidance, not advice.",
} as const;

const money = (value: number): string =>
  formatCurrency(value, undefined, { fractionDigits: Number.isInteger(value) ? 0 : 2 });

export const eachMonthText = (eachMonth: number): string =>
  eachMonth > 0 ? `Your budget leaves ${money(eachMonth)} each month.` : GOALS_IN_ORDER.noneLeft;

function listNames(names: ReadonlyArray<string>): string {
  const last = names.at(-1) ?? "";
  return names.length < 2 ? last : `${names.slice(0, -1).join(", ")} and ${last}`;
}

export function goalOrderBlockText(block: GoalOrderBlock): string {
  if (block.reason === "no-money-in") {
    return YEAR_PLAN.noIncome;
  }
  if (block.reason === "payment-not-in-budget") {
    const names = listNames(block.items.map(({ name }) => name));
    return block.items.length === 1
      ? `Flump cannot tell whether your budget counts the payment to ${names}, so no month is worked out.`
      : `Flump cannot tell whether your budget counts the payments to ${names}, so no month is worked out.`;
  }
  if (block.names.length === 0) {
    return "Part of your budget is not set, so what is left each month is not known.";
  }
  const verb = block.names.length === 1 ? "is" : "are";
  return `${listNames(block.names)} ${verb} not set in your budget, so what is left each month is not known.`;
}

export const goalOrderBlockLink = (block: GoalOrderBlock): string =>
  block.reason === "payment-not-in-budget" ? GOALS_IN_ORDER.linkEntry : GOALS_IN_ORDER.toBudget;

export function goalsWithoutAmountText({
  withoutAmount,
}: Pick<GoalOrderFacts, "withoutAmount">): string {
  if (withoutAmount.length === 0) {
    return "";
  }
  return withoutAmount.length === 1
    ? `${listNames(withoutAmount)} has no amount, so it cannot take a place yet.`
    : `${listNames(withoutAmount)} have no amount, so they cannot take a place yet.`;
}

export function goalOrderTimeText(time: GoalOrderTime): string {
  switch (time.status) {
    case "months":
      return formatGoalMonth(time.reachBy);
    case "no-rate":
      return GOALS_IN_ORDER.noRate;
    case "waits":
      return `Waits for a rate on ${time.on}`;
    case "no-estimate":
      return GOALS_IN_ORDER.noEstimate;
  }
}

export function monthsLaterText(monthsLater: number): string {
  if (monthsLater === 0) {
    return GOALS_IN_ORDER.sameMonth;
  }
  const months = Math.abs(monthsLater);
  return `${months} ${months === 1 ? "month" : "months"} ${monthsLater > 0 ? "later" : "earlier"}`;
}

export const paidNowText = (paidNow: number): string =>
  paidNow > 0 ? `${money(paidNow)} a month is paid now.` : "Nothing is paid in now.";

export interface GoalOrderLine {
  label: string;
  value: string;
  change?: string;
}

export function goalOrderLines(
  { item, now, inOrder }: GoalOrderRow,
  change: GoalOrderChange | null,
): Array<GoalOrderLine> {
  const ownDate = goalDateMonth(item.ownDate);
  return [
    ...(inOrder
      ? [
          {
            label: GOALS_IN_ORDER.inThisOrder,
            value: goalOrderTimeText(inOrder),
            ...(change?.monthsLater != null && { change: monthsLaterText(change.monthsLater) }),
          },
        ]
      : []),
    ...(change?.saved
      ? [{ label: GOALS_IN_ORDER.inSavedOrder, value: goalOrderTimeText(change.saved) }]
      : []),
    { label: GOALS_IN_ORDER.now, value: goalOrderTimeText(now) },
    ...(ownDate ? [{ label: GOALS_IN_ORDER.ownDate, value: formatGoalMonth(ownDate) }] : []),
  ];
}

export const assumedRateText = (rows: ReadonlyArray<GoalOrderRow>): string =>
  rows.some(({ now, inOrder }) =>
    [now, inOrder].some((time) => time?.status === "months" && time.assumedRate),
  )
    ? PROMO_REVERT_ASSUMED_LINE
    : "";

export const moveLabel = (name: string, move: "up" | "down"): string => `Move ${name} ${move}`;

export function goalOrderMoved(
  item: GoalOrderEntry & { name: string },
  move: GoalOrderMove,
  order: ReadonlyArray<GoalOrderEntry>,
): string {
  const place = order.findIndex(({ kind, id }) => kind === item.kind && id === item.id) + 1;
  if (move === "take-out" || place === 0) {
    return `${item.name} taken out of the order.`;
  }
  return `${item.name} is now ${place} of ${order.length}.`;
}

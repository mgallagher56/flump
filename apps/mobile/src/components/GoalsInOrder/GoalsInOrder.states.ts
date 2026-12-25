import { GOAL_FACTS, SAVED_ORDER } from "../../features/budget/yearPlanTestData";
import type { GoalsInOrderProps } from "./GoalsInOrder";

const order = {
  saved: SAVED_ORDER,
  keep: () => Promise.resolve(true),
  saving: false,
  problem: null,
  clearProblem: () => undefined,
};
const ready = (over = {}) => ({ status: "ready" as const, facts: { ...GOAL_FACTS, ...over } });
const base = {
  goals: ready(),
  order,
  offline: false,
  onOpenBudget: () => undefined,
  onOpenSavings: () => undefined,
  onOpenDebt: () => undefined,
  onOpenPlus: () => undefined,
};

export const goalsInOrderStates = {
  saved: base,
  nothingInTheOrder: { ...base, order: { ...order, saved: [] } },
  nothingLeft: { ...base, goals: ready({ leftOver: -40 }) },
  paymentNotLinked: {
    ...base,
    goals: ready({
      items: GOAL_FACTS.items.map((item) => ({ ...item, inBudget: item.kind !== "debt" })),
    }),
  },
  noGoalsOrDebts: { ...base, goals: ready({ items: [] }) },
  loading: { ...base, goals: { status: "loading" as const } },
  goalsNotRead: { ...base, goals: { status: "error" as const, retry: () => undefined } },
  keepingNeedsPlus: { ...base, order: { ...order, problem: "plus" as const } },
} satisfies Record<string, GoalsInOrderProps>;

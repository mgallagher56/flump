import { PLAN_ACTION } from "@flump/copy/plan";
import type { PlusPlansProps } from "./PlusPlans";

const noop = () => undefined;
const shared = {
  status: "ready",
  prices: [
    { plan: "monthly", price: "£4.99" },
    { plan: "annual", price: "£44.99" },
  ],
  picked: "monthly",
  onPick: noop,
  busy: false,
  problem: null,
  notice: null,
  onRestore: noop,
  marketingOrigin: "https://flump.io",
} as const;

export const plusPlansStates = {
  notAsked: { ...shared, status: "notAsked", prices: [] },
  loading: { ...shared, status: "loading", prices: [] },
  loadFailed: { ...shared, status: "failed", prices: [] },
  ready: shared,
  purchaseFailed: { ...shared, problem: PLAN_ACTION.purchaseFailed },
  pending: { ...shared, status: "paying", notice: PLAN_ACTION.pending },
  hasPlus: { ...shared, hasPlus: true },
} satisfies Record<string, PlusPlansProps>;

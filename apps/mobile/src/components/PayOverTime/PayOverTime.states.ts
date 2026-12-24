import { paid, THREE_SALARIES } from "../PayLineChart/PayLineChart.states";
import type { PayOverTimeProps } from "./PayOverTime";

const done = async () => undefined;

const base = {
  held: { kind: "salary", amount: 45_000 },
  thisMonth: "2026-12",
  ukRules: true,
  onRetry: () => undefined,
  changes: { add: done, change: done, remove: done },
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payOverTimeStates = {
  line: { ...base, entries: THREE_SALARIES },
  onePay: { ...base, entries: [paid(null, 45_000, { current: true })] },
  /** A new salary kept on the phone until it can be sent. */
  waiting: {
    ...base,
    waiting: true,
    held: { kind: "salary", amount: 50_000 },
    entries: THREE_SALARIES,
  },
  /** The same, with no pay history read before it. */
  firstWaiting: { ...base, waiting: true, entries: [] },
  loading: { ...base, entries: null },
  loadingLine: { ...base, entries: null, hasLine: true },
  offline: { ...base, entries: null, offline: true },
  notLoaded: { ...base, entries: null, loadFailed: true },
} satisfies Record<string, PayOverTimeProps>;

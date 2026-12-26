import { ACME, TODAY } from "../../data/businessTestData";
import type { BusinessYearFormProps } from "./BusinessYearForm";

const noop = () => undefined;
const base = {
  payments: ACME.payments,
  moneyIn: ACME.moneyIn,
  today: TODAY,
  money: (amount: number) => `£${amount.toFixed(2)}`,
  state: "idle",
  asked: null,
  onDownload: noop,
  onCancel: noop,
} satisfies BusinessYearFormProps;

export const businessYearFormStates = {
  ready: base,
  preparing: { ...base, state: "pending", asked: { from: "2025-04-01", to: "2026-03-31" } },
  offline: { ...base, offline: true },
} satisfies Record<string, BusinessYearFormProps>;

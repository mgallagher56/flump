import type { EarlierMonthFormProps } from "./EarlierMonthForm";

const noop = () => undefined;
const BASIS = { countProperty: true, countStudentLoan: false, countPension: true };

const CURRENT = "a0000000-0000-4000-8000-000000000001";
const MORTGAGE = "a0000000-0000-4000-8000-000000000002";
const BANK = "a0000000-0000-4000-8000-000000000003";
const CLOSED = "a0000000-0000-4000-8000-000000000004";

const base = {
  inputs: {
    month: "2026-11",
    basis: BASIS,
    accounts: [
      { id: CURRENT, name: "Current account", type: "Current", balance: 1500 },
      { id: MORTGAGE, name: "Mortgage", type: "Mortgage", balance: -180_000 },
      { id: BANK, name: "Joint account", type: "Current", balance: 900, connectionId: "c1" },
      { id: CLOSED, name: "Old ISA", type: "Saving", balance: 0, closedOn: "2026-10-05" },
    ],
    details: [
      { accountId: CURRENT, year: 2026, month: 8, value: -120.5 },
      { accountId: CURRENT, year: 2026, month: 10, value: 1400 },
      { accountId: MORTGAGE, year: 2026, month: 10, value: -180_400 },
      { accountId: BANK, year: 2026, month: 9, value: 875.25, source: "connected" },
    ],
  },
  onSave: async () => ({ status: "saved" }),
  onCancel: noop,
} satisfies EarlierMonthFormProps;

export const earlierMonthFormStates = {
  open: base,
  offline: { ...base, offline: true },
  keptOffline: { ...base, savesLater: true },
  leftOut: {
    ...base,
    inputs: { ...base.inputs, basis: { ...BASIS, countProperty: false } },
  },
} satisfies Record<string, EarlierMonthFormProps>;

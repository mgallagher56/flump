import type { ImportMatch } from "@flump/finance-engine/imports";
import type { ImportMatchCardProps } from "./ImportMatchCard";

const noop = () => {};

const CASH: ImportMatch = {
  id: "cash",
  area: "accounts",
  name: "Cash and emergency savings",
  value: 5000,
  rows: [
    { part: "accounts", ref: "easy", name: "Easy access saver", value: 6250 },
    { part: "accounts", ref: "isa", name: "Cash ISA", value: 3000 },
  ],
  choices: ["file", "saved", "both"],
  suggested: "file",
  choice: "file",
  version: "v-cash",
};

const LIVING: ImportMatch = {
  ...CASH,
  id: "living",
  area: "budget",
  name: "General living and outgoings",
  value: 900,
  rows: [340, 145, 210, 60].map((value, i) => ({
    part: "changes",
    ref: `line-${i}`,
    name: `Line ${i}`,
    value,
  })),
};

const shared = { onPick: noop };

export const importMatchCardStates = {
  file: { ...shared, match: CASH, choice: "file" },
  saved: { ...shared, match: CASH, choice: "saved" },
  both: { ...shared, match: CASH, choice: "both" },
  manyRows: { ...shared, match: LIVING, choice: "file" },
  saving: { ...shared, match: CASH, choice: "file", disabled: true },
} satisfies Record<string, ImportMatchCardProps>;

import type { BreathingRoomChoicesProps } from "./BreathingRoomChoices";

const saved = async () => "saved" as const;

const base = {
  spending: [
    {
      id: "rent",
      name: "Rent",
      category: "housing",
      monthly: 950,
      fixedReason: "housing",
      isEssential: true,
      onChange: saved,
    },
    {
      id: "energy",
      name: "Energy",
      category: "bills",
      monthly: 80,
      fixedReason: null,
      isEssential: true,
      onChange: saved,
    },
    {
      id: "eating",
      name: "Eating out",
      category: "expenses",
      monthly: 90,
      fixedReason: null,
      isEssential: false,
      onChange: saved,
    },
    {
      id: "saving",
      name: "Monthly saving",
      category: "savings",
      monthly: 150,
      fixedReason: null,
      isEssential: false,
      onChange: null,
    },
  ],
  accounts: [
    { id: "current", name: "Current account", balance: 1300 },
    { id: "savings", name: "Easy access savings", balance: 3200 },
  ],
  income: [{ id: "benefit", name: "Child Benefit", monthly: 113 }],
  excludedAccountIds: ["current"],
  keptIncomeIds: [],
  onSaveExcluded: saved,
  onSaveKept: saved,
  onDone: () => undefined,
} satisfies BreathingRoomChoicesProps;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const breathingRoomChoicesStates = {
  renter: base,
  nothingYet: { ...base, spending: [], accounts: [], income: [] },
  savesLater: { ...base, savesLater: true },
} satisfies Record<string, BreathingRoomChoicesProps>;

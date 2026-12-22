import type { ChildCostsProps } from "./ChildCosts";

const base = {
  onAdd: async () => "saved" as const,
  makeKey: () => "key",
  initiallyOpen: true,
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const childCostsStates = {
  closed: { ...base, entries: [], initiallyOpen: false },
  open: { ...base, entries: [] },
  someAdded: {
    ...base,
    entries: [
      { name: "Nursery", category: "expenses" },
      { name: "School uniform", category: "children" },
    ],
  },
  allPresent: {
    ...base,
    entries: [
      { name: "Childcare or nursery", category: "children" },
      { name: "After-school club", category: "children" },
      { name: "School meals", category: "children" },
      { name: "School uniform", category: "children" },
      { name: "Children's activities", category: "children" },
      { name: "Pocket money", category: "children" },
      { name: "Child maintenance", category: "children" },
    ],
  },
} satisfies Record<string, ChildCostsProps>;

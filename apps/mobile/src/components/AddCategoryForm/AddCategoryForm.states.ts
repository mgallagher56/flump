import type { AddCategoryFormProps } from "./AddCategoryForm";

const base = {
  existing: ["housing", "bills", "expenses", "savings", "income", "pets"],
  onAdd: () => undefined,
  onCancel: () => undefined,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const addCategoryFormStates = {
  empty: base,
  saving: { ...base, saving: true },
  failed: {
    ...base,
    error: "We could not add that category. Nothing has changed. Try again.",
  },
  offline: { ...base, offline: true },
  savesLater: { ...base, savesLater: true },
} satisfies Record<string, AddCategoryFormProps>;

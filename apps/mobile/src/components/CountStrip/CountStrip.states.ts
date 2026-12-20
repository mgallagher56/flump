import type { CountStripProps } from "./CountStrip";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const countStripStates = {
  review: {
    items: [
      { key: "new", label: "New balances", value: 10 },
      { key: "overwrite", label: "Replaced", value: 1 },
      { key: "unchanged", label: "Unchanged", value: 2 },
      { key: "kept", label: "Skipped", value: 3 },
    ],
  },
  saved: {
    items: [
      { key: "saved", label: "Saved", value: 1200 },
      { key: "skipped", label: "Skipped", value: 0 },
    ],
  },
} satisfies Record<string, CountStripProps>;

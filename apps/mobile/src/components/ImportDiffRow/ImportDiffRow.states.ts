import type { ImportDiffRowProps } from "./ImportDiffRow";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const importDiffRowStates = {
  newBalance: {
    month: "October 2026",
    account: "Cash ISA",
    value: "£4,250",
    prior: "None",
    status: "New",
    tone: "info",
  },
  replaces: {
    month: "October 2026",
    account: "Everyday current account",
    value: "£1,205",
    prior: "£1,180",
    status: "Replaces",
    tone: "info",
  },
  unchanged: {
    month: "September 2026",
    account: "Credit card",
    value: "-£300",
    prior: "-£300",
    status: "No change",
    tone: "neutral",
  },
  flaggedTicked: {
    month: "October 2026",
    account: "Everyday current account",
    value: "£1,205",
    prior: "£1,180",
    status: "Will be saved",
    tone: "warning",
  },
  flaggedSkipped: {
    month: "October 2026",
    account: "Everyday current account",
    value: "£1,205",
    prior: "£1,180",
    status: "Skipped unless ticked",
    tone: "neutral",
  },
} satisfies Record<string, ImportDiffRowProps>;

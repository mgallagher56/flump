import { createElement } from "react";
import { Text } from "../Text/Text";
import type { CollapsibleSectionProps } from "./CollapsibleSection";

const body = (words: string) => createElement(Text, null, words);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const collapsibleSectionStates = {
  closed: {
    title: "Balance history",
    description: "This account's balance each month, as recorded.",
    summary: "4 months recorded",
    tile: { name: "history", tone: "accent" },
    children: body("The chart and each month's balance."),
  },
  open: {
    title: "Your plan details",
    description:
      "These saved details make the estimate. Nothing changes until you select Save plan.",
    summary: "Retirement age 62. Until age 90. Target £24,000 a year.",
    tile: { name: "clipboard-list", tone: "neutral" },
    defaultOpen: true,
    children: body("The plan form."),
  },
  noSummary: {
    title: "Estimated return from your recorded balances",
    tile: { name: "chart-line", tone: "sage" },
    children: body("One card per investment account."),
  },
} satisfies Record<string, CollapsibleSectionProps>;

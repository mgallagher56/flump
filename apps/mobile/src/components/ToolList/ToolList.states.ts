import { TOOL_DOMAIN_TONE, TOOL_ITEMS } from "../../navigation/toolItems";
import type { ToolListProps } from "./ToolList";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const toolListStates = {
  /** Every tool, in web's order with web's names and colours. */
  all: {
    tools: TOOL_ITEMS.map((tool) => ({ ...tool, tone: TOOL_DOMAIN_TONE[tool.domain] })),
    onOpen: noop,
  },
  /** One row. */
  one: {
    tools: [
      {
        slug: "overdraft-cost-and-payoff-calculator",
        title: "Overdraft interest cost calculator",
        description:
          "Estimate a year's interest on an arranged overdraft from the balance and rate you enter.",
        icon: "wallet",
        tone: "apricot",
      },
    ],
    onOpen: noop,
  },
} satisfies Record<string, ToolListProps>;

import type { SplitRowProps } from "./SplitRow";

const noop = () => undefined;

export const splitRowStates = {
  cost: {
    label: "Dinner by the river",
    detail: "19 Dec 2026, paid by Priya, paid as €58.00",
    figure: "£50.00",
    figureDetail: "Your part £25.00",
    onPress: noop,
    accessibilityHint: "Opens the cost to change or delete",
  },
  settle: {
    label: "Priya pays you",
    figure: "£5.00",
    action: {
      label: "Mark as paid",
      accessibilityLabel: "Mark as paid: Priya pays you",
      onPress: noop,
    },
  },
  deadline: {
    label: "Confirmation statement",
    detail: "Due 4 Jan 2027, every year. Last done 2 Jan 2026",
    onPress: noop,
    accessibilityHint: "Opens the date to change or delete",
    action: {
      label: "Mark as done",
      accessibilityLabel: "Mark as done: Confirmation statement",
      onPress: noop,
    },
  },
  person: { label: "Tom", detail: "Left the group", figure: "Settled", divided: true },
  activity: { label: "You added Flat, £90.00", detail: "18 Dec 2026" },
} satisfies Record<string, SplitRowProps>;

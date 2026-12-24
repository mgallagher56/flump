import type { TickBoxProps } from "./TickBox";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const tickBoxStates = {
  unticked: { label: "Replace the value you entered (£1,200.00)", checked: false, onChange: noop },
  ticked: { label: "Replace the value you entered (£1,200.00)", checked: true, onChange: noop },
  mixed: { label: "Tick all", checked: false, mixed: true, onChange: noop },
  withHint: {
    label: "Gym membership",
    accessibilityLabel: "Add: Gym membership",
    hint: "A matching record is already in Flump. This one is not ticked, so it is skipped unless you tick it.",
    checked: false,
    onChange: noop,
  },
  disabledTicked: { label: "Gym membership", checked: true, disabled: true, onChange: noop },
  disabledUnticked: { label: "Gym membership", checked: false, disabled: true, onChange: noop },
  stamped: {
    label: "Cards and loans",
    stamp: { name: "credit-card", tone: "apricot" },
    checked: false,
    onChange: noop,
  },
  stampedTicked: {
    label: "Cards and loans",
    stamp: { name: "credit-card", tone: "apricot" },
    checked: true,
    onChange: noop,
  },
  tile: {
    label: "Pension and retirement",
    stamp: { name: "landmark", tone: "sky" },
    tile: true,
    checked: false,
    onChange: noop,
  },
  tileTicked: {
    label: "Pension and retirement",
    stamp: { name: "landmark", tone: "sky" },
    tile: true,
    checked: true,
    onChange: noop,
  },
  longLabel: {
    label:
      "Record this value instead of this month's bank balance, for a current account with a long name",
    checked: true,
    onChange: noop,
  },
} satisfies Record<string, TickBoxProps>;

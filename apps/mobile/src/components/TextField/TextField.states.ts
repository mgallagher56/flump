import type { TextFieldProps } from "./TextField";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const textFieldStates = {
  filled: { value: "Sam", onChangeText: noop, accessibilityLabel: "First name" },
  empty: { value: "", onChangeText: noop, accessibilityLabel: "Last name" },
  multiline: {
    value: "The chart on Home does not load.\nIt shows an empty box.",
    onChangeText: noop,
    accessibilityLabel: "Your message",
    multiline: true,
    maxLength: 4000,
  },
  disabled: { value: "Sam", onChangeText: noop, accessibilityLabel: "First name", editable: false },
} satisfies Record<string, TextFieldProps>;

import { createElement } from "react";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import type { FormFieldProps } from "./FormField";

// A .ts file (the native file set), so the element is made without JSX.
const input = (label: string, value: number | null) =>
  createElement(CurrencyInput, {
    value,
    onValueChange: () => undefined,
    accessibilityLabel: label,
  });

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const formFieldStates = {
  default: { label: "Current account", children: input("Current account", 1204.5) },
  withHint: {
    label: "Mortgage",
    hint: "The balance on your latest statement.",
    children: input("Mortgage", null),
  },
  withInfo: {
    label: "Your own goal",
    info: { term: "Your own goal", body: "The amount you want to reach." },
    children: input("Your own goal", 25_000),
  },
  withError: {
    label: "Savings",
    hint: "The balance on your latest statement.",
    error: "Enter an amount in pounds, like 1,204.50.",
    children: input("Savings", null),
  },
  row: {
    label: "Monthly rent",
    hint: "The whole rent for your home.",
    layout: "row",
    children: createElement(CurrencyInput, {
      look: "line",
      value: 850,
      onValueChange: () => undefined,
      accessibilityLabel: "Monthly rent",
    }),
  },
} satisfies Record<string, FormFieldProps>;

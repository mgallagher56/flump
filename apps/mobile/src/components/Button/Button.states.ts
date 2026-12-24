import { createElement } from "react";
import { ProviderMark } from "../ProviderMark/ProviderMark";
import type { ButtonProps } from "./Button";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const buttonStates = {
  primary: { label: "Save", variant: "primary" },
  secondary: { label: "Cancel", variant: "secondary" },
  outline: { label: "Add an account", variant: "outline" },
  ghost: { label: "Not now", variant: "ghost" },
  link: { label: "Read the privacy notice", variant: "link", accessibilityRole: "link" },
  /** A link in running text (Accounts' "See how it has changed"), web's basisLink. */
  inlineLink: {
    label: "See how it has changed",
    variant: "link",
    size: "inline",
    accessibilityRole: "link",
  },
  danger: { label: "Delete account", variant: "danger" },
  dangerSubtle: { label: "Remove", variant: "dangerSubtle" },
  /** The monthly check-in's choices (A10). */
  choice: { label: "Keep this balance", variant: "choice" },
  choiceStrong: { label: "Update", variant: "choiceStrong" },
  choiceDisabled: { label: "Update", variant: "choiceStrong", disabled: true },
  small: { label: "Edit", size: "sm" },
  large: { label: "Start your check-in", size: "lg" },
  icon: { label: "Add a goal", variant: "outline", size: "sm", icon: "plus" },
  /** A company's mark before the words. */
  leading: {
    label: "Continue with Google",
    variant: "secondary",
    leading: createElement(ProviderMark, { provider: "google" }),
  },
  pending: { label: "Saving", pending: true },
  disabled: { label: "Save", disabled: true },
} satisfies Record<string, ButtonProps>;

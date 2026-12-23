import type { NamedTextInputProps } from "./NamedTextInput";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const namedTextInputStates = {
  filled: { name: "Weeks off", defaultValue: "39" },
  blank: { name: "Weeks off" },
  locked: { name: "Weeks off", defaultValue: "39", editable: false },
} satisfies Record<string, NamedTextInputProps>;

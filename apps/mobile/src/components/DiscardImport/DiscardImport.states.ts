import type { DiscardImportProps } from "./DiscardImport";

const discard = async () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const discardImportStates = {
  ready: { onDiscard: discard },
  inList: { onDiscard: discard, name: "Easy access saver, October 2026" },
  saving: { onDiscard: discard, disabled: true },
} satisfies Record<string, DiscardImportProps>;

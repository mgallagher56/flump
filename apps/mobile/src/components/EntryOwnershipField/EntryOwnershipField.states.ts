import type { EntryOwnershipFieldProps } from "./EntryOwnershipField";

const onChange = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const entryOwnershipFieldStates = {
  sole: { value: { ownership: "sole", sharePercent: null }, onChange },
  joint: { value: { ownership: "joint", sharePercent: 60 }, onChange },
  shareMissing: { value: { ownership: "joint", sharePercent: null }, tried: true, onChange },
} satisfies Record<string, EntryOwnershipFieldProps>;

import type { CommitBarProps } from "./CommitBar";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const commitBarStates = {
  ready: {
    summary: "10 new balances, 1 replaced, 2 unchanged, 3 skipped.",
    label: "Save 11 monthly balances",
    pendingLabel: "Saving…",
    onCommit: noop,
  },
  nothingToSave: {
    summary: "0 new balances, 0 replaced, 4 unchanged.",
    label: "Nothing to save",
    pendingLabel: "Saving…",
    disabled: true,
    onCommit: noop,
  },
  checking: {
    summary: "Updating changes…",
    label: "Save 11 monthly balances",
    pendingLabel: "Saving…",
    disabled: true,
    onCommit: noop,
  },
  saving: {
    summary: "10 new balances, 1 replaced, 2 unchanged.",
    label: "Save 11 monthly balances",
    pendingLabel: "Saving…",
    pending: true,
    onCommit: noop,
  },
} satisfies Record<string, CommitBarProps>;

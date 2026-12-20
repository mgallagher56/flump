import { createElement } from "react";
import { Text } from "../Text/Text";
import type { WarningSheetProps } from "./WarningSheet";

const noop = () => {};

const body = createElement(Text, null, "This deletes these entries from Flump.");

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const warningSheetStates = {
  open: {
    visible: true,
    title: "Delete 2 work log entries?",
    children: body,
    confirmLabel: "Delete and save",
    pendingLabel: "Saving…",
    onConfirm: noop,
    onCancel: noop,
  },
  saving: {
    visible: true,
    title: "Delete 2 work log entries?",
    children: body,
    confirmLabel: "Delete and save",
    pendingLabel: "Saving…",
    pending: true,
    onConfirm: noop,
    onCancel: noop,
  },
  failed: {
    visible: true,
    title: "Delete 2 work log entries?",
    children: body,
    confirmLabel: "Delete and save",
    pendingLabel: "Saving…",
    error:
      "The changes could not be saved, so your records are as they were. Try again in a moment.",
    onConfirm: noop,
    onCancel: noop,
  },
} satisfies Record<string, WarningSheetProps>;

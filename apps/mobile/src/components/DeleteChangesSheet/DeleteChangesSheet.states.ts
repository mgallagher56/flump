import type { ChangeRow } from "@flump/finance-engine/imports";
import type { DeleteChangesSheetProps } from "./DeleteChangesSheet";

const noop = () => {};

const del = (ref: string, kind: string, title: string): ChangeRow => ({
  ref,
  kind,
  action: "delete",
  status: "ready",
  possibleDuplicate: false,
  title,
  fields: [],
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const deleteChangesSheetStates = {
  one: {
    visible: true,
    deletes: [del("a", "tax_record", "Flat rent")],
    onConfirm: noop,
    onCancel: noop,
  },
  several: {
    visible: true,
    deletes: [
      del("a", "work_log", "Website changes"),
      del("b", "work_log", "Training day"),
      del("c", "work_log", "  "),
    ],
    onConfirm: noop,
    onCancel: noop,
  },
  withAccount: {
    visible: true,
    deletes: [del("a", "account", "Old savings"), del("b", "budget_entry", "Gym")],
    onConfirm: noop,
    onCancel: noop,
  },
  saving: {
    visible: true,
    deletes: [del("a", "tax_record", "Flat rent")],
    onConfirm: noop,
    onCancel: noop,
    pending: true,
  },
  failed: {
    visible: true,
    deletes: [del("a", "tax_record", "Flat rent")],
    onConfirm: noop,
    onCancel: noop,
    error:
      "The changes could not be saved, so your records are as they were. Try again in a moment.",
  },
} satisfies Record<string, DeleteChangesSheetProps>;

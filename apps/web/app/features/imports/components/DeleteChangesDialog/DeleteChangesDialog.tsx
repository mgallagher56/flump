import { firstOf } from "@flump/finance-engine/imports";
import type { ChangeRow } from "@flump/finance-engine/imports";
import { ConfirmDialog } from "@repo/ui";
import type { FC } from "react";
import {
  andMore,
  DELETE_CONFIRM_LABEL,
  DELETE_DIALOG_UNDO,
  deleteDialogAccountsLine,
  deleteDialogLead,
  deleteDialogTitle,
  UNTITLED,
} from "../../importCopy";
import { body, line, titleList } from "./DeleteChangesDialog.styles";

/** The warning lists this many titles, then a count of the rest. */
const MAX_LISTED_DELETES = 10;

export interface DeleteChangesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The records the save deletes. */
  deletes: ReadonlyArray<Pick<ChangeRow, "ref" | "kind" | "title">>;
  /** Commits with `confirmDeletes: true`. Only this dialog's confirm calls it. */
  onConfirm: () => void | Promise<void>;
  pending?: boolean;
  error?: string | null;
  /** Where focus goes when the dialog closes and its opener is gone (see ConfirmDialog). */
  returnFocusTo?: () => HTMLElement | null;
}

/**
 * The warning before a change set that deletes records is saved. It names the ticked deletes
 * (their titles as plain text) and says the whole change can be undone for 30 days.
 */
export const DeleteChangesDialog: FC<DeleteChangesDialogProps> = ({
  open,
  onOpenChange,
  deletes,
  onConfirm,
  pending = false,
  error,
  returnFocusTo,
}) => {
  const n = deletes.length;
  const kinds = [...new Set(deletes.map((d) => d.kind))];
  const accounts = deletes.filter((d) => d.kind === "account").length;
  const { shown, more } = firstOf(deletes, MAX_LISTED_DELETES);
  return (
    <ConfirmDialog
      cancelLabel="Cancel"
      confirmLabel={DELETE_CONFIRM_LABEL}
      description={
        <div className={body()}>
          <p className={line()}>{deleteDialogLead(n)}</p>
          <ul className={titleList()} data-testid="delete-changes-list" id="delete-changes-list">
            {shown.map((d) => (
              <li key={d.ref}>{d.title.trim() === "" ? UNTITLED : d.title}</li>
            ))}
            {more > 0 ? <li>{andMore(more)}</li> : null}
          </ul>
          {accounts > 0 ? <p className={line()}>{deleteDialogAccountsLine(accounts)}</p> : null}
          <p className={line()}>{DELETE_DIALOG_UNDO}</p>
        </div>
      }
      error={error}
      id="delete-changes-dialog"
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open={open}
      pending={pending}
      pendingLabel="Saving…"
      returnFocusTo={returnFocusTo}
      scope={n === 1 ? "single" : "bulk"}
      title={deleteDialogTitle(n, kinds)}
      tone="danger"
    />
  );
};

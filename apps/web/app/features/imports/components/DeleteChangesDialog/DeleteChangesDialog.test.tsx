import type { ChangeRow } from "@flump/finance-engine/imports";
import { CHANGE_ROWS, MANY_DELETES_PREVIEW } from "@flump/finance-engine/imports-fixtures";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { DeleteChangesDialog } from "./DeleteChangesDialog";

const DELETES = CHANGE_ROWS.filter((c) => c.action === "delete" && c.status === "ready");

/** A ready account delete titled with the account's live name. */
const account = (ref: string, title: string): ChangeRow => {
  const base = DELETES[0];
  if (!base) {
    throw new Error("the fixtures hold a ready delete");
  }
  return { ...base, ref, kind: "account", title };
};

const renderDialog = (deletes: ReadonlyArray<ChangeRow> = DELETES) => {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <DeleteChangesDialog
      deletes={deletes}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open
    />,
  );
  return { onConfirm, onOpenChange };
};

describe("DeleteChangesDialog", () => {
  it("names each ticked delete and says the change can be undone", () => {
    renderDialog();
    expect(screen.getByRole("alertdialog", { name: "Delete 2 work log entries?" })).toBeDefined();
    const list = within(screen.getByTestId("delete-changes-list"));
    expect(list.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Test entry",
      "Duplicate of client call",
    ]);
    expect(screen.getByText("This deletes these entries from Flump:")).toBeDefined();
    expect(screen.getByText(/undo the whole change for 30 days/)).toBeDefined();
  });

  it("lists the first 10 titles, then a count of the rest", () => {
    renderDialog(MANY_DELETES_PREVIEW.changes);
    const items = within(screen.getByTestId("delete-changes-list")).getAllByRole("listitem");
    // 12 deletes: 10 named, then "and 2 more".
    expect(items).toHaveLength(11);
    expect(items[9]?.textContent).toBe("Old entry 10");
    expect(items[10]?.textContent).toBe("and 2 more");
  });

  it("confirms only from its own delete button; cancel does not", async () => {
    const user = userEvent.setup();
    const { onConfirm, onOpenChange } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole("button", { name: "Delete and save" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("names the accounts it deletes and says their history comes back on undo", () => {
    renderDialog([account("a1", "Rainy day"), account("a2", "Old ISA")]);
    expect(screen.getByRole("alertdialog", { name: "Delete 2 accounts?" })).toBeDefined();
    const list = within(screen.getByTestId("delete-changes-list"));
    expect(list.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Rainy day",
      "Old ISA",
    ]);
    expect(
      screen.getByText(
        "Deleting accounts also deletes their balance history and savings goals. Undo brings them back.",
      ),
    ).toBeDefined();
  });

  it("says nothing about account history when no account is deleted", () => {
    renderDialog();
    expect(screen.queryByText(/balance history/)).toBeNull();
  });

  it("uses the single-item title for one delete", () => {
    renderDialog(DELETES.slice(0, 1));
    expect(screen.getByRole("alertdialog", { name: "Delete 1 work log entry?" })).toBeDefined();
    expect(screen.getByText("This deletes this entry from Flump:")).toBeDefined();
  });
});

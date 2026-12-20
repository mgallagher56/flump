import { initialChangeSelection } from "@flump/finance-engine/imports";
import type { ChangeRow } from "@flump/finance-engine/imports";
import {
  BUSINESS_DETAILS_ROW,
  CHANGE_ROWS,
  INVOICE_ENTRY_SWAP,
  INVOICE_NOTES_WITH_IBAN,
} from "@flump/finance-engine/imports-fixtures";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ChangeReviewTable } from "./ChangeReviewTable";

const renderTable = (
  changes: ReadonlyArray<ChangeRow> = CHANGE_ROWS,
  ticked: ReadonlySet<string> = initialChangeSelection(CHANGE_ROWS),
  changed?: ReadonlySet<string>,
) => {
  const onToggle = vi.fn();
  render(
    <ChangeReviewTable changed={changed} changes={changes} onToggle={onToggle} ticked={ticked} />,
  );
  return onToggle;
};

const tick = (ref: string) => screen.getByTestId<HTMLInputElement>(`change-tick-${ref}`);

/** A ready work log edit. */
const workLogEdit = (ref: string): ChangeRow => ({
  ref,
  kind: "work_log",
  action: "edit",
  status: "ready",
  title: ref,
  possibleDuplicate: false,
  fields: [],
});

describe("ChangeReviewTable", () => {
  it("shows the kind, then Add, Edit and Delete in that order", () => {
    renderTable();
    expect(screen.getByRole("heading", { level: 2, name: "Work log" })).toBeDefined();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Add",
      "Edit",
      "Delete",
    ]);
  });

  it("ticks ready changes and leaves a possible duplicate unticked with a neutral note", () => {
    renderTable();
    expect(tick("c1").checked).toBe(true);
    expect(tick("c5").checked).toBe(true);
    expect(tick("c2").checked).toBe(false);
    expect(tick("c2").disabled).toBe(false);
    expect(within(screen.getByTestId("change-row-c2")).getByText(/already in Flump/)).toBeDefined();
  });

  it("leaves a change to the business details unticked, with a note about the warning", () => {
    const rows = [...CHANGE_ROWS, BUSINESS_DETAILS_ROW];
    renderTable(rows, initialChangeSelection(rows));
    expect(tick("s1").checked).toBe(false);
    expect(tick("s1").disabled).toBe(false);
    const row = within(screen.getByTestId("change-row-s1"));
    // The note stays true once ticked: it is saved only if ticked, after a warning.
    expect(
      row.getByText(
        "This changes the business details on every invoice. It starts unticked, so it is saved only if you tick it. You confirm a warning before it is saved.",
      ),
    ).toBeDefined();
    // Its address carries a sort code and account number: the payment details note too, on its
    // own line and naming the field.
    expect(
      row.getByText(
        "The business address looks like it has bank details in it. Check any payment details carefully before you save.",
      ).tagName,
    ).toBe("SPAN");
    // Before and after values, as plain text.
    expect(row.getByText("Studio Ltd")).toBeDefined();
    expect(row.getByText("North Studio Ltd")).toBeDefined();
  });

  it("notes payment details in an invoice note, without the business details warning", () => {
    renderTable([INVOICE_NOTES_WITH_IBAN], new Set(["i9"]));
    const row = within(screen.getByTestId("change-row-i9"));
    expect(
      row.getByText(
        "The invoice note looks like it has bank details in it. Check any payment details carefully before you save.",
      ),
    ).toBeDefined();
    expect(row.queryByText(/business details/)).toBeNull();
    expect(tick("i9").checked).toBe(true);
  });

  it("gives no payment details note to text without them", () => {
    const plain = {
      ...BUSINESS_DETAILS_ROW,
      fields: [{ name: "businessAddress", before: null, after: "Leeds", format: "text" as const }],
    };
    renderTable([plain], new Set());
    expect(screen.queryByText(/bank details/)).toBeNull();
  });

  it("disables conflict and blocked changes with a plain reason", () => {
    renderTable(CHANGE_ROWS, new Set(["c4", "c7"]));
    expect(tick("c4").disabled).toBe(true);
    expect(tick("c4").checked).toBe(false);
    expect(tick("c7").disabled).toBe(true);
    expect(
      within(screen.getByTestId("change-row-c4")).getByText(
        /changed since the change was prepared/,
      ),
    ).toBeDefined();
    expect(within(screen.getByTestId("change-row-c7")).getByText(/on an invoice/)).toBeDefined();
  });

  it("names the action in each tick box", () => {
    renderTable();
    expect(screen.getByRole("checkbox", { name: "Delete: Test entry" })).toBeDefined();
    expect(screen.getByRole("checkbox", { name: "Add: Client call" })).toBeDefined();
  });

  it("reports ticks and unticks", async () => {
    const user = userEvent.setup();
    const onToggle = renderTable();
    await user.click(tick("c2"));
    expect(onToggle).toHaveBeenLastCalledWith("c2", true);
    await user.click(tick("c5"));
    expect(onToggle).toHaveBeenLastCalledWith("c5", false);
  });

  it("shows an edit as Field, Now and After, with money in pence", () => {
    renderTable();
    const table = within(screen.getByRole("table", { name: "Edit: Logo revisions" }));
    expect(table.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Field",
      "Now",
      "After",
    ]);
    const amount = table.getByRole("rowheader", { name: "Amount" }).closest("tr");
    // 3 hours at £40 before, 4.5 hours at £40 after.
    expect(within(amount as HTMLElement).getByText("£120.00")).toBeDefined();
    expect(within(amount as HTMLElement).getByText("£180.00")).toBeDefined();
    const add = within(screen.getByRole("table", { name: "Add: Website build, sprint 3" }));
    expect(add.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Field", "Value"]);
    // 6.5 hours at £45 = £292.50; the date reads in full.
    expect(add.getByText("£292.50")).toBeDefined();
    expect(add.getByText("8 December 2026")).toBeDefined();
  });

  it("names stored choices as the forms do, never their ids", () => {
    const row: ChangeRow = {
      ref: "b1",
      kind: "budget_entry",
      action: "edit",
      status: "ready",
      title: "Pay",
      possibleDuplicate: false,
      fields: [
        { name: "ownership", before: "joint", after: "sole", format: "text" },
        { name: "linkKind", before: null, after: "take_home", format: "text" },
      ],
    };
    renderTable([row], new Set(["b1"]));
    const table = within(screen.getByRole("table", { name: "Edit: Pay" }));
    const cells = table.getAllByRole("cell").map((c) => c.textContent);
    expect(cells).toEqual(["Joint", "Sole (yours only)", "Not set", "Your take-home pay"]);
  });

  it("shows a draft invoice edit with the invoicing form's labels and totals in pounds", () => {
    const row: ChangeRow = {
      ref: "i1",
      kind: "invoice",
      action: "edit",
      status: "ready",
      title: "INV-0007: Acme Ltd",
      possibleDuplicate: false,
      fields: [
        { name: "vatRatePct", before: null, after: 20, format: "number" },
        { name: "subtotal", before: 427.75, after: 427.75, format: "money" },
        { name: "vatAmount", before: 0, after: 85.55, format: "money" },
        { name: "total", before: 427.75, after: 513.3, format: "money" },
      ],
    };
    renderTable([row], new Set(["i1"]));
    expect(screen.getByRole("heading", { level: 2, name: "Draft invoices" })).toBeDefined();
    const table = within(screen.getByRole("table", { name: "Edit: INV-0007: Acme Ltd" }));
    expect(table.getAllByRole("rowheader").map((c) => c.textContent)).toEqual([
      "VAT rate (%)",
      "Subtotal",
      "VAT",
      "Total",
    ]);
    // By hand: VAT 20% of £427.75 = £85.55; total £427.75 + £85.55 = £513.30.
    expect(table.getAllByRole("cell").map((c) => c.textContent)).toEqual([
      "Not set",
      "20",
      "£427.75",
      "£427.75",
      "£0.00",
      "£85.55",
      "£427.75",
      "£513.30",
    ]);
  });

  it("shows which work log entries a draft holds now and after, so a swap at the same count shows", () => {
    renderTable([INVOICE_ENTRY_SWAP], new Set(["i3"]));
    const table = within(screen.getByRole("table", { name: "Edit: INV-0007: Acme Ltd" }));
    expect(table.getAllByRole("rowheader").map((c) => c.textContent)).toEqual([
      "Work log entries",
      "Number of entries",
      "Subtotal",
      "VAT",
      "Total",
    ]);
    const cells = table.getAllByRole("cell").map((c) => c.textContent);
    expect(cells.slice(0, 2)).toEqual([
      "20 January 2026: Design work\n21 January 2026: Logo sketches",
      "20 January 2026: Design work\n3 February 2026: Build the API",
    ]);
    // Same count, so only the entries row tells the swap apart.
    expect(cells.slice(2, 4)).toEqual(["2", "2"]);
  });

  it("says an invoice whose entry another invoice took cannot be saved, apart from a non-draft", () => {
    const row: ChangeRow = {
      ref: "i4",
      kind: "invoice",
      action: "add",
      status: "conflict",
      code: "entry_linked",
      title: "Acme Ltd",
      possibleDuplicate: false,
      fields: [],
    };
    renderTable([row], new Set());
    const item = within(screen.getByTestId("change-row-i4"));
    expect(
      item.getByText(
        "A work log entry on this invoice is now on another invoice, so this change cannot be saved.",
      ),
    ).toBeDefined();
    expect(item.queryByText(/no longer a draft/)).toBeNull();
    expect(screen.getByTestId<HTMLInputElement>("change-tick-i4").disabled).toBe(true);
  });

  it("notes on a draft that its totals use a work log change in the list", () => {
    const row: ChangeRow = {
      ref: "i5",
      kind: "invoice",
      action: "add",
      status: "ready",
      title: "Acme Ltd",
      possibleDuplicate: false,
      requires: ["w1"],
      fields: [],
    };
    renderTable([row, { ...row, ref: "i6", requires: [] }], new Set(["i5"]));
    expect(
      within(screen.getByTestId("change-row-i5")).getByText(
        "These totals use a work log change in this list, so this draft is saved only with that change.",
      ),
    ).toBeDefined();
    expect(within(screen.getByTestId("change-row-i6")).queryByText(/saved only with/)).toBeNull();
  });

  it("notes on a work log change that a ready draft in the list uses it", () => {
    const draft: ChangeRow = {
      ref: "i5",
      kind: "invoice",
      action: "add",
      status: "ready",
      title: "Acme Ltd",
      possibleDuplicate: false,
      requires: ["w1"],
      fields: [],
    };
    // i6 uses w2 but is a conflict, so w2 gets no note.
    const blocked: ChangeRow = { ...draft, ref: "i6", status: "conflict", requires: ["w2"] };
    renderTable([draft, blocked, workLogEdit("w1"), workLogEdit("w2")], new Set(["i5", "w1"]));
    const note =
      "A draft invoice in this list uses this change, so unticking it also unticks the draft.";
    expect(within(screen.getByTestId("change-row-w1")).getByText(note)).toBeDefined();
    expect(within(screen.getByTestId("change-row-w2")).queryByText(note)).toBeNull();
  });

  it("says a blocked invoice is no longer a draft", () => {
    const row: ChangeRow = {
      ref: "i2",
      kind: "invoice",
      action: "delete",
      status: "blocked",
      code: "locked",
      title: "INV-0003: Acme Ltd",
      possibleDuplicate: false,
      fields: [],
    };
    renderTable([row], new Set());
    expect(
      within(screen.getByTestId("change-row-i2")).getByText(
        "This invoice is no longer a draft, so it cannot be changed here.",
      ),
    ).toBeDefined();
  });

  it("renders staged text as plain text, never markup", () => {
    const html = "<img src=x onerror=alert(1)><b>Bold</b>";
    renderTable([{ ...CHANGE_ROWS[0], ref: "x1", title: html, fields: [] }], new Set(["x1"]));
    expect(screen.getByText(html)).toBeDefined();
    expect(document.querySelector("#change-review img")).toBeNull();
    expect(document.querySelector("#change-review b")).toBeNull();
  });

  it("marks changes that changed since the page was opened", () => {
    renderTable(CHANGE_ROWS, new Set(), new Set(["c3"]));
    expect(
      within(screen.getByTestId("change-row-c3")).getByText("Changed since you opened this page"),
    ).toBeDefined();
    expect(within(screen.getByTestId("change-row-c1")).queryByText(/Changed since/)).toBeNull();
  });
});

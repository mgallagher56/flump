import { initialChangeSelection } from "@flump/finance-engine/imports";
import type { ChangeRow } from "@flump/finance-engine/imports";
import {
  BUSINESS_DETAILS_ROW,
  CHANGE_ROWS,
  FIRST_LOAD_ROWS,
  INVOICE_ENTRY_SWAP,
  INVOICE_NOTES_WITH_IBAN,
  INVOICE_WITH_OWN_NUMBER,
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
  const onToggleAll = vi.fn();
  render(
    <ChangeReviewTable
      changed={changed}
      changes={changes}
      onToggle={onToggle}
      onToggleAll={onToggleAll}
      ticked={ticked}
    />,
  );
  return { onToggle, onToggleAll };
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

const refs = (rows: ReadonlyArray<ChangeRow>) => rows.map((r) => r.ref);

describe("ChangeReviewTable", () => {
  it("shows one table for each kind: adds, then edits, then deletes", () => {
    renderTable();
    expect(screen.getByRole("heading", { level: 2, name: "Work log" })).toBeDefined();
    const table = screen.getByRole("table", { name: "Work log" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((h) => h.textContent),
    ).toEqual(["Entry", "Date", "Amount", "What happens"]);
    const actions = within(table)
      .getAllByRole("checkbox")
      .map((box) => box.closest("label")?.textContent?.split(":")[0]);
    expect(actions).toEqual(["Add", "Add", "Edit", "Edit", "Delete", "Delete", "Delete"]);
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
    expect(row.getByText("Business name: North Studio Ltd, was Studio Ltd")).toBeDefined();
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
    const { onToggle } = renderTable();
    await user.click(tick("c2"));
    expect(onToggle).toHaveBeenLastCalledWith("c2", true);
    await user.click(tick("c5"));
    expect(onToggle).toHaveBeenLastCalledWith("c5", false);
  });

  it("shows an edit as what it will be and what it was, with money in pence", () => {
    renderTable();
    const edit = within(screen.getByTestId("change-row-c3"));
    // 3 hours at £40 before, 4.5 hours at £40 after.
    const amount = edit.getByText("£180.00").closest("td") as HTMLElement;
    expect(amount.textContent).toBe("£180.00was £120.00");
    expect(edit.getByText("Hours worked: 4.5, was 3")).toBeDefined();
    // A field the edit leaves as it is does not read as a change.
    expect(edit.queryByText(/Hourly rate/)).toBeNull();
    const add = within(screen.getByTestId("change-row-c1"));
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
    expect(screen.getByText("Ownership: Sole (yours only), was Joint")).toBeDefined();
    expect(screen.getByText("Linked to: Your take-home pay, was Not set")).toBeDefined();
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
    // By hand: VAT 20% of £427.75 = £85.55; total £427.75 + £85.55 = £513.30.
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "VAT rate (%): 20, was Not set",
      "VAT: £85.55, was £0.00",
    ]);
    expect(screen.getByText("£513.30").closest("td")?.textContent).toBe("£513.30was £427.75");
  });

  it("shows which work log entries a draft holds now and before, so a swap at the same count shows", () => {
    renderTable([INVOICE_ENTRY_SWAP], new Set(["i3"]));
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)[0]).toBe(
      "Work log entries: 20 January 2026: Design work\n3 February 2026: Build the API, was 20 January 2026: Design work\n21 January 2026: Logo sketches",
    );
  });

  describe("summarised new records", () => {
    const start = initialChangeSelection(FIRST_LOAD_ROWS);

    it("shows the count, dates, total and largest, with every row one press away", async () => {
      const user = userEvent.setup();
      const { onToggle } = renderTable(FIRST_LOAD_ROWS, start);
      const tax = within(screen.getByRole("table", { name: "Self Assessment records" }));
      const group = tax.getByRole("checkbox", { name: "Rental property, expenses, 2025/26" });
      const cells = within(group.closest("tr") as HTMLElement);
      expect(cells.getByText("4 entries.")).toBeDefined();
      expect(cells.getByText("2 May 2025 to 20 January 2026")).toBeDefined();
      // 90 + 240.50 + 65 + 410 = 805.50.
      expect(cells.getByText("£805.50")).toBeDefined();
      expect(cells.getByText("Largest: Roof tiles, £410.00")).toBeDefined();
      expect(screen.queryByTestId("change-tick-t1")).toBeNull();
      const show = cells.getByRole("button", { name: /^Show all 4/ });
      expect(show.getAttribute("aria-expanded")).toBe("false");
      await user.click(show);
      expect(show.getAttribute("aria-expanded")).toBe("true");
      await user.click(tick("t1"));
      expect(onToggle).toHaveBeenLastCalledWith("t1", false);
    });

    it("always lists a repeating record, a possible duplicate and a draft invoice", () => {
      renderTable(FIRST_LOAD_ROWS, start);
      for (const ref of ["t5", "t6", "i1"]) {
        expect(screen.getByTestId(`change-row-${ref}`)).toBeDefined();
      }
    });

    it("shows month-end balances from first to last, never added up", () => {
      renderTable(FIRST_LOAD_ROWS, start);
      expect(screen.getByText("£4,200.00 to £4,650.00")).toBeDefined();
      expect(screen.queryByText("£17,700.00")).toBeNull();
    });

    it("says how many of the group are ticked, with a mixed tick", () => {
      const some = new Set([...start].filter((ref) => ref !== "t2"));
      renderTable(FIRST_LOAD_ROWS, some);
      const group = screen.getByRole<HTMLInputElement>("checkbox", {
        name: "Rental property, expenses, 2025/26",
      });
      expect(group.indeterminate).toBe(true);
      expect(within(group.closest("tr") as HTMLElement).getByText("3 of 4")).toBeDefined();
    });

    it("opens a group whose rows changed, so the change shows", () => {
      renderTable(FIRST_LOAD_ROWS, start, new Set(["t2"]));
      expect(
        within(screen.getByTestId("change-row-t2")).getByText("Changed since you opened this page"),
      ).toBeDefined();
    });

    it("ticks and unticks everything, one kind, or one group", async () => {
      const user = userEvent.setup();
      const { onToggleAll } = renderTable(FIRST_LOAD_ROWS, start);
      await user.click(screen.getByRole("checkbox", { name: "Tick everything" }));
      expect(onToggleAll).toHaveBeenLastCalledWith(FIRST_LOAD_ROWS, false);
      await user.click(screen.getByRole("checkbox", { name: "Tick all in Month-end balances" }));
      expect(refs(onToggleAll.mock.lastCall?.[0])).toEqual(["b1", "b2", "b3", "b4"]);
      await user.click(
        screen.getByRole("checkbox", { name: "Rental property, expenses, 2025/26" }),
      );
      expect(refs(onToggleAll.mock.lastCall?.[0])).toEqual(["t1", "t2", "t3", "t4"]);
      expect(onToggleAll.mock.lastCall?.[1]).toBe(false);
    });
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

  it("notes on a draft that it keeps its own number", () => {
    renderTable([INVOICE_WITH_OWN_NUMBER], new Set(["i5"]));
    expect(
      within(screen.getByTestId("change-row-i5")).getByText(/keeps its own number, STUDIO-17/),
    ).toBeDefined();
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

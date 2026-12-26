import {
  BUSINESS_DETAILS_PREVIEW,
  BUSINESS_DETAILS_ROW,
  INVOICE_STATUS_PREVIEW,
  INVOICE_STATUS_ROWS,
  TAX_RECORD_ROW,
  CHANGE_COMMITTED_BATCH,
  CHANGE_EXPIRED_BATCH,
  CHANGE_PREVIEW,
  CHANGE_PREVIEW_AFTER_CONFLICT,
  CHANGE_ROWS,
  CHANGE_REVERTED_BATCH,
  CHANGE_STAGED_BATCH,
  changePreview,
  INVOICE_ENTRY_SWAP,
  REVERTED_BATCH,
  DISCARDED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import type { ImportActions } from "../../useImportActions";
import { ImportReviewPage } from "./ImportReviewPage";
import type { ImportReviewPageProps } from "./ImportReviewPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const NOW = new Date("2026-12-10T12:00:00Z");

const makeActions = (over: Partial<ImportActions> = {}): ImportActions => ({
  preview: vi.fn(async () => CHANGE_PREVIEW),
  commit: vi.fn(async () => CHANGE_COMMITTED_BATCH),
  revert: vi.fn(async () => REVERTED_BATCH),
  discard: vi.fn(async () => DISCARDED_BATCH),
  ...over,
});

const renderPage = (props: Partial<ImportReviewPageProps> = {}) => {
  const actions = props.actions ?? makeActions();
  render(
    <MemoryRouter>
      <ImportReviewPage
        actions={actions}
        batch={CHANGE_STAGED_BATCH}
        existingAccounts={[]}
        initialPreview={CHANGE_PREVIEW}
        now={NOW}
        {...props}
      />
    </MemoryRouter>,
  );
  return actions;
};

const openWithBusiness = () => renderPage({ initialPreview: BUSINESS_DETAILS_PREVIEW });

const tick = (ref: string) => screen.getByTestId<HTMLInputElement>(`change-tick-${ref}`);

const conflictError = () => {
  const err = new BackendError("client", "/imports/x/commit", 409);
  err.code = "import_conflict";
  return err;
};

const invoiceWarning = () => screen.findByRole("alertdialog", { name: /as paid\?$/ });
const confirmInvoices = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(within(await invoiceWarning()).getByRole("button", { name: "Confirm and save" }));
const tickInvoices = async (user: ReturnType<typeof userEvent.setup>) => {
  for (const ref of ["c5", "c6", "p1", "p2", "p3"]) {
    await user.click(tick(ref));
  }
  await user.click(screen.getByTestId("import-commit"));
};

describe("ImportReviewPage, for changes to records", () => {
  it("opens on the staged changes with nothing written", () => {
    const actions = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Review changes" })).toBeDefined();
    expect(screen.getByText(/7 changes prepared for your work log/)).toBeDefined();
    expect(screen.getByTestId("import-status").textContent).toBe(
      "1 to add, 1 to edit, 2 to delete, 1 skipped, 2 cannot be saved. These changes expire in 7 days.",
    );
    // Ticked: c1 add, c3 edit, c5 and c6 deletes. c2 duplicate unticked; c4 and c7 unavailable.
    expect(screen.getByTestId("import-plan").textContent).toBe(
      "1 to add, 1 to edit, 2 to delete, 1 skipped, 2 cannot be saved.",
    );
    expect(screen.getByTestId("import-commit").textContent).toBe("Save 4 changes");
    expect(actions.commit).not.toHaveBeenCalled();
  });

  it("saves without the delete warning when no delete is ticked", async () => {
    const user = userEvent.setup();
    const actions = renderPage();
    await user.click(tick("c5"));
    await user.click(tick("c6"));
    await user.click(screen.getByTestId("import-commit"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(actions.commit).toHaveBeenCalledWith({ rows: ["c1", "c3"] }, 3);
    expect(await screen.findByRole("heading", { name: "Changes saved" })).toBeDefined();
    expect(document.activeElement?.id).toBe("import-result");
  });

  it("asks before saving deletes, and only its confirm sends confirmDeletes", async () => {
    const user = userEvent.setup();
    const actions = renderPage();
    await user.click(screen.getByTestId("import-commit"));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 2 work log entries?" });
    expect(actions.commit).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(actions.commit).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("import-commit"));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Delete and save",
      }),
    );
    expect(actions.commit).toHaveBeenCalledTimes(1);
    expect(actions.commit).toHaveBeenCalledWith(
      { rows: ["c1", "c3", "c5", "c6"], confirmDeletes: true },
      3,
    );
    expect(await screen.findByRole("heading", { name: "Changes saved" })).toBeDefined();
  });

  describe("invoices to issue or mark as paid", () => {
    it("starts them unticked, and names each invoice, its dates and tax year before saving", async () => {
      const user = userEvent.setup();
      const actions = renderPage({ initialPreview: INVOICE_STATUS_PREVIEW });
      expect(["p1", "p2", "p3"].map((ref) => tick(ref).checked)).toEqual([false, false, false]);
      await tickInvoices(user);
      const dialog = await screen.findByRole("alertdialog", {
        name: "Issue or mark 3 invoices as paid?",
      });
      expect(
        within(dialog)
          .getAllByRole("listitem")
          .map((item) => item.textContent),
      ).toEqual([
        "INV-0007: Harbour LtdThis draft for £144.00, dated 1 Mar 2026, will be issued.",
        "INV-0005: Quayside LtdThis invoice for £144.00, dated 1 Mar 2026, will be marked as paid on 5 Apr 2026. It will count as paid in the 2025/26 tax year.",
        "INV-0006: Slipway LtdThis draft for £144.00, dated 1 Mar 2026, will be issued and marked as paid on 6 Apr 2026. It will count as paid in the 2026/27 tax year.",
      ]);
      expect(within(dialog).getByText(/does not add it to Self Assessment/)).toBeDefined();
      expect(actions.commit).not.toHaveBeenCalled();
      await confirmInvoices(user);
      expect(actions.commit).toHaveBeenCalledWith(
        { rows: ["c1", "c3", "p1", "p2", "p3"], confirmInvoiceStatus: true },
        3,
      );
    });

    it("says on the page, where rows can be unticked, that the free plan's limit refused the save", async () => {
      const user = userEvent.setup();
      const limit = new BackendError("client", "/imports/x/commit", 403);
      limit.code = "plan_limit_reached";
      renderPage({
        initialPreview: INVOICE_STATUS_PREVIEW,
        actions: makeActions({ commit: vi.fn(() => Promise.reject(limit)) }),
      });
      await tickInvoices(user);
      await confirmInvoices(user);
      expect((await screen.findByTestId("import-error")).textContent).toContain(
        "The drafts you ticked to issue would pass the free plan's limit for this month.",
      );
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(tick("p1").checked).toBe(true);
    });

    it("says that keeping an order of goals needs Flump Plus when the save is refused for it", async () => {
      const user = userEvent.setup();
      const refusal = new BackendError("client", "/imports/x/commit", 403);
      refusal.code = "plus_required";
      renderPage({
        initialPreview: INVOICE_STATUS_PREVIEW,
        actions: makeActions({ commit: vi.fn(() => Promise.reject(refusal)) }),
      });
      await tickInvoices(user);
      await confirmInvoices(user);
      expect((await screen.findByTestId("import-error")).textContent).toContain(
        "keeping an order of your goals is part of Flump Plus",
      );
    });

    it("asks about the business details, the invoices, then the deletes, and sends each flag", async () => {
      const user = userEvent.setup();
      const actions = renderPage({
        initialPreview: changePreview([
          ...CHANGE_ROWS,
          BUSINESS_DETAILS_ROW,
          ...INVOICE_STATUS_ROWS,
        ]),
      });
      await user.click(tick("s1"));
      await user.click(tick("p2"));
      await user.click(screen.getByTestId("import-commit"));
      for (const [name, button] of [
        ["Change your business details?", "Change and save"],
        ["Mark 1 invoice as paid?", "Confirm and save"],
        ["Delete 2 work log entries?", "Delete and save"],
      ] as const) {
        expect(actions.commit).not.toHaveBeenCalled();
        const dialog = await screen.findByRole("alertdialog", { name });
        await user.click(within(dialog).getByRole("button", { name: button }));
      }
      expect(actions.commit).toHaveBeenCalledWith(
        {
          rows: ["c1", "c3", "c5", "c6", "s1", "p2"],
          confirmBusinessDetails: true,
          confirmInvoiceStatus: true,
          confirmDeletes: true,
        },
        3,
      );
    });

    it("warns about Self Assessment records only while one is ticked in the same save", async () => {
      const user = userEvent.setup();
      renderPage({ initialPreview: changePreview([TAX_RECORD_ROW, ...INVOICE_STATUS_ROWS]) });
      const check = /Check that none of them is for these invoices/;
      await user.click(tick("p2"));
      await user.click(screen.getByTestId("import-commit"));
      expect(within(await invoiceWarning()).getByText(check)).toBeDefined();
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      await user.click(tick("t1"));
      await user.click(screen.getByTestId("import-commit"));
      expect(within(await invoiceWarning()).queryByText(check)).toBeNull();
    });

    it("names the invoices an undo puts back to draft", async () => {
      const user = userEvent.setup();
      renderPage({
        batch: { ...CHANGE_COMMITTED_BATCH, backToDraft: ["INV-0006", "INV-0007"] },
        initialPreview: null,
      });
      await user.click(screen.getByTestId("import-undo"));
      expect((await screen.findByRole("alertdialog")).textContent).toContain(
        "2 invoices will go back to draft. If you have sent any of them to a client, keep them issued instead.INV-0006, INV-0007",
      );
    });
  });

  describe("a change to the business details (owner decision, 11 December 2026)", () => {
    it("starts unticked, and saving without it needs no business details warning", async () => {
      const user = userEvent.setup();
      const actions = openWithBusiness();
      expect(tick("s1").checked).toBe(false);
      await user.click(tick("c5"));
      await user.click(tick("c6"));
      await user.click(screen.getByTestId("import-commit"));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(actions.commit).toHaveBeenCalledWith({ rows: ["c1", "c3"] }, 3);
    });

    it("asks before saving it, and only the warning's confirm sends confirmBusinessDetails", async () => {
      const user = userEvent.setup();
      const actions = openWithBusiness();
      await user.click(tick("c5"));
      await user.click(tick("c6"));
      await user.click(tick("s1"));
      await user.click(screen.getByTestId("import-commit"));
      const dialog = await screen.findByRole("alertdialog", {
        name: "Change your business details?",
      });
      expect(within(dialog).getByText(/including ones already issued or sent/)).toBeDefined();
      expect(within(dialog).getByText("North Studio Ltd")).toBeDefined();
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      expect(actions.commit).not.toHaveBeenCalled();
      await user.click(screen.getByTestId("import-commit"));
      await user.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Change and save",
        }),
      );
      expect(actions.commit).toHaveBeenCalledTimes(1);
      expect(actions.commit).toHaveBeenCalledWith(
        { rows: ["c1", "c3", "s1"], confirmBusinessDetails: true },
        3,
      );
      expect(await screen.findByRole("heading", { name: "Changes saved" })).toBeDefined();
    });

    it("with deletes ticked too, asks about the business details, then the deletes", async () => {
      const user = userEvent.setup();
      const actions = openWithBusiness();
      await user.click(tick("s1"));
      await user.click(screen.getByTestId("import-commit"));
      await user.click(
        within(
          await screen.findByRole("alertdialog", { name: "Change your business details?" }),
        ).getByRole("button", { name: "Change and save" }),
      );
      expect(actions.commit).not.toHaveBeenCalled();
      const deletes = await screen.findByRole("alertdialog", {
        name: "Delete 2 work log entries?",
      });
      await user.click(within(deletes).getByRole("button", { name: "Delete and save" }));
      expect(actions.commit).toHaveBeenCalledTimes(1);
      expect(actions.commit).toHaveBeenCalledWith(
        {
          rows: ["c1", "c3", "c5", "c6", "s1"],
          confirmDeletes: true,
          confirmBusinessDetails: true,
        },
        3,
      );
    });

    it("returns focus to the save button when either warning is cancelled (WCAG 2.4.3)", async () => {
      const user = userEvent.setup();
      openWithBusiness();
      await user.click(tick("s1"));
      await user.click(screen.getByTestId("import-commit"));
      await user.click(
        within(
          await screen.findByRole("alertdialog", { name: "Change your business details?" }),
        ).getByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("import-commit")));
      // Chained: the delete warning opens from the business details warning, which is gone by
      // the time it closes, yet focus still lands on the save button, never the page body.
      await user.click(screen.getByTestId("import-commit"));
      await user.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Change and save",
        }),
      );
      await user.click(
        within(
          await screen.findByRole("alertdialog", { name: "Delete 2 work log entries?" }),
        ).getByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("import-commit")));
    });

    it("drops the business details confirmation when the delete warning is cancelled", async () => {
      const user = userEvent.setup();
      const actions = openWithBusiness();
      await user.click(tick("s1"));
      await user.click(screen.getByTestId("import-commit"));
      await user.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Change and save",
        }),
      );
      await user.click(
        within(
          await screen.findByRole("alertdialog", { name: "Delete 2 work log entries?" }),
        ).getByRole("button", { name: "Cancel" }),
      );
      // Saving again asks about the business details first, again.
      await user.click(screen.getByTestId("import-commit"));
      await user.click(
        within(
          await screen.findByRole("alertdialog", { name: "Change your business details?" }),
        ).getByRole("button", { name: "Cancel" }),
      );
      await user.click(tick("s1"));
      await user.click(screen.getByTestId("import-commit"));
      await user.click(
        within(
          await screen.findByRole("alertdialog", { name: "Delete 2 work log entries?" }),
        ).getByRole("button", { name: "Delete and save" }),
      );
      // The business details change is no longer ticked, so its confirmation is not sent.
      expect(actions.commit).toHaveBeenCalledWith(
        { rows: ["c1", "c3", "c5", "c6"], confirmDeletes: true },
        3,
      );
    });

    it("shows a failed save inside the business details warning", async () => {
      const user = userEvent.setup();
      renderPage({
        initialPreview: BUSINESS_DETAILS_PREVIEW,
        actions: makeActions({
          commit: vi.fn(async () => {
            throw new BackendError("server", "/imports/x/commit", 500);
          }),
        }),
      });
      await user.click(tick("c5"));
      await user.click(tick("c6"));
      await user.click(tick("s1"));
      await user.click(screen.getByTestId("import-commit"));
      const dialog = await screen.findByRole("alertdialog");
      await user.click(within(dialog).getByRole("button", { name: "Change and save" }));
      expect((await within(dialog).findByRole("alert")).textContent).toContain(
        "your records are as they were",
      );
      expect(screen.queryByTestId("import-error")).toBeNull();
    });
  });

  it("on a conflict checks again and marks the changes that changed", async () => {
    const user = userEvent.setup();
    const actions = renderPage({
      actions: makeActions({
        commit: vi.fn(async () => {
          throw conflictError();
        }),
        preview: vi.fn(async () => CHANGE_PREVIEW_AFTER_CONFLICT),
      }),
    });
    await user.click(screen.getByTestId("import-commit"));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Delete and save",
      }),
    );
    const notice = await screen.findByTestId("import-notice");
    expect(actions.preview).toHaveBeenCalledTimes(1);
    expect(notice.textContent).toContain("Nothing was saved. 2 entries have changed");
    await waitFor(() => expect(document.activeElement?.id).toBe("import-notice"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(tick("c3").disabled).toBe(true);
    expect(tick("c3").checked).toBe(false);
    expect(
      within(screen.getByTestId("change-row-c5")).getByText("Changed since you opened this page"),
    ).toBeDefined();
    // c4 was a conflict before, so it is not marked as changed.
    expect(within(screen.getByTestId("change-row-c4")).queryByText(/Changed since/)).toBeNull();
    expect(screen.getByTestId("import-plan").textContent).toBe(
      "1 to add, 1 to delete, 1 skipped, 4 cannot be saved.",
    );
    expect(screen.getByRole("heading", { level: 1, name: "Review changes" })).toBeDefined();
  });

  it("shows an error and stays on the review when the save fails for another reason", async () => {
    const user = userEvent.setup();
    const actions = renderPage({
      actions: makeActions({
        commit: vi.fn(async () => {
          throw new BackendError("server", "/imports/x/commit", 500);
        }),
      }),
    });
    await user.click(tick("c5"));
    await user.click(tick("c6"));
    await user.click(screen.getByTestId("import-commit"));
    expect((await screen.findByTestId("import-error")).textContent).toContain(
      "your records are as they were",
    );
    expect(actions.preview).not.toHaveBeenCalled();
  });

  it("ticks and unticks a draft together with the work log change its totals use", async () => {
    const user = userEvent.setup();
    const draft = { ...INVOICE_ENTRY_SWAP, ref: "i1", requires: ["c3"] };
    const actions = renderPage({ initialPreview: changePreview([draft, ...CHANGE_ROWS]) });
    expect([tick("i1").checked, tick("c3").checked]).toEqual([true, true]);
    await user.click(tick("c3"));
    expect([tick("i1").checked, tick("c3").checked]).toEqual([false, false]);
    await user.click(tick("i1"));
    expect([tick("i1").checked, tick("c3").checked]).toEqual([true, true]);
    await user.click(tick("c5"));
    await user.click(tick("c6"));
    await user.click(screen.getByTestId("import-commit"));
    expect(actions.commit).toHaveBeenCalledWith({ rows: ["i1", "c1", "c3"] }, 3);
  });

  it("says so when a refused commit unticks a draft that needs a work log change not ticked", async () => {
    const user = userEvent.setup();
    // At opening the draft used no change in the list; by the commit it uses c2 (unticked).
    const draft = { ...INVOICE_ENTRY_SWAP, ref: "i1" };
    const actions = renderPage({
      initialPreview: changePreview([draft, ...CHANGE_ROWS]),
      actions: makeActions({
        commit: vi.fn(async () => {
          throw conflictError();
        }),
        preview: vi.fn(async () => changePreview([{ ...draft, requires: ["c2"] }, ...CHANGE_ROWS])),
      }),
    });
    await user.click(tick("c5"));
    await user.click(tick("c6"));
    expect([tick("i1").checked, tick("c2").checked]).toEqual([true, false]);
    await user.click(screen.getByTestId("import-commit"));
    expect(actions.commit).toHaveBeenCalledWith({ rows: ["i1", "c1", "c3"] }, 3);
    const notice = await screen.findByTestId("import-notice");
    expect(notice.textContent).toContain(
      "Nothing was saved. A draft invoice could not be saved without the work log change it uses, so it is no longer ticked. Tick it again to save both.",
    );
    await waitFor(() => expect(document.activeElement?.id).toBe("import-notice"));
    expect(screen.queryByTestId("import-error")).toBeNull();
    expect([tick("i1").checked, tick("c2").checked]).toEqual([false, false]);
    // The work log row says the draft uses it.
    expect(
      within(screen.getByTestId("change-row-c2")).getByText(
        "A draft invoice in this list uses this change, so unticking it also unticks the draft.",
        { exact: false },
      ),
    ).toBeDefined();
    // Ticking the draft again ticks both.
    await user.click(tick("i1"));
    expect([tick("i1").checked, tick("c2").checked]).toEqual([true, true]);
  });

  it("disables saving when nothing is ticked", async () => {
    const user = userEvent.setup();
    renderPage();
    for (const ref of ["c1", "c3", "c5", "c6"]) {
      await user.click(tick(ref));
    }
    const button = screen.getByTestId<HTMLButtonElement>("import-commit");
    expect(button.textContent).toBe("Nothing to save");
    expect(button.disabled).toBe(true);
  });

  it("undoes saved changes within 30 days, with counts that fit a change set", async () => {
    const user = userEvent.setup();
    const actions = renderPage({
      batch: CHANGE_COMMITTED_BATCH,
      initialPreview: null,
      actions: makeActions({ revert: vi.fn(async () => CHANGE_REVERTED_BATCH) }),
    });
    expect(screen.getByText("4 changes saved, 1 skipped.")).toBeDefined();
    expect(screen.getByText("Undo until")).toBeDefined();
    await user.click(screen.getByTestId("import-undo"));
    await user.click(await screen.findByRole("button", { name: "Undo changes" }));
    expect(actions.revert).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("heading", { name: "Changes undone" })).toBeDefined();
    expect(screen.getByText("Changes undone: 3 restored, 1 deleted.")).toBeDefined();
    expect(screen.queryByTestId("import-undo")).toBeNull();
  });

  it("offers no undo once 30 days have passed", () => {
    // Committed 10 Dec 2026 10:05 UTC; the undo ends 9 Jan 2027 10:05 UTC.
    renderPage({
      batch: CHANGE_COMMITTED_BATCH,
      initialPreview: null,
      now: new Date("2027-01-09T10:05:00Z"),
    });
    expect(screen.queryByTestId("import-undo")).toBeNull();
    expect(
      screen.getByText("Changes can be undone for 30 days after they are saved."),
    ).toBeDefined();
  });

  it("still offers undo a minute before the 30 days end", () => {
    renderPage({
      batch: CHANGE_COMMITTED_BATCH,
      initialPreview: null,
      now: new Date("2027-01-09T10:04:00Z"),
    });
    expect(screen.getByTestId("import-undo")).toBeDefined();
  });

  it("explains expired changes with no way to save them", () => {
    renderPage({ batch: CHANGE_EXPIRED_BATCH, initialPreview: null });
    expect(screen.getByText("These changes have expired")).toBeDefined();
    expect(screen.queryByTestId("import-commit")).toBeNull();
  });

  it("shows one notice at a time: error over conflict over invalid changes", async () => {
    const user = userEvent.setup();
    const invalid = { ...CHANGE_PREVIEW, totals: { ...CHANGE_PREVIEW.totals, errors: 2 } };
    // Invalid changes alone.
    const { unmount } = render(
      <MemoryRouter>
        <ImportReviewPage
          actions={makeActions()}
          batch={CHANGE_STAGED_BATCH}
          existingAccounts={[]}
          initialPreview={invalid}
          now={NOW}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/2 changes were not valid/)).toBeDefined();
    expect(screen.queryByText(/changes have changed|Nothing was saved/)).toBeNull();
    unmount();

    // A conflict replaces the invalid-changes alert.
    renderPage({
      initialPreview: invalid,
      actions: makeActions({
        commit: vi.fn(async () => {
          throw conflictError();
        }),
        preview: vi.fn(async () => ({
          ...CHANGE_PREVIEW_AFTER_CONFLICT,
          totals: invalid.totals,
        })),
      }),
    });
    await user.click(tick("c5"));
    await user.click(tick("c6"));
    await user.click(screen.getByTestId("import-commit"));
    await screen.findByTestId("import-notice");
    expect(screen.getByTestId("import-notice").textContent).toContain("Nothing was saved");
    expect(screen.queryByText(/not valid and will not be saved/)).toBeNull();
  });

  it("shows only the error when a commit error and a conflict notice both exist", async () => {
    const user = userEvent.setup();
    let calls = 0;
    renderPage({
      actions: makeActions({
        commit: vi.fn(async () => {
          calls += 1;
          if (calls === 1) {
            throw conflictError();
          }
          throw new BackendError("server", "/imports/x/commit", 500);
        }),
        preview: vi.fn(async () => CHANGE_PREVIEW_AFTER_CONFLICT),
      }),
    });
    await user.click(tick("c5"));
    await user.click(tick("c6"));
    await user.click(screen.getByTestId("import-commit"));
    await screen.findByTestId("import-notice");
    await user.click(screen.getByTestId("import-commit"));
    await screen.findByTestId("import-error");
    expect(screen.queryByTestId("import-notice")).toBeNull();
  });

  it("moves focus to the notice again on a second conflict with the same text", async () => {
    const user = userEvent.setup();
    renderPage({
      actions: makeActions({
        commit: vi.fn(async () => {
          throw conflictError();
        }),
        preview: vi
          .fn()
          .mockResolvedValueOnce(CHANGE_PREVIEW_AFTER_CONFLICT)
          .mockResolvedValueOnce(
            changePreview(
              CHANGE_PREVIEW_AFTER_CONFLICT.changes.map((c) =>
                c.ref === "c1" || c.ref === "c6"
                  ? { ...c, status: "conflict", code: "stale_target" }
                  : c,
              ),
            ),
          ),
      }),
    });
    await user.click(tick("c5"));
    await user.click(tick("c6"));
    await user.click(screen.getByTestId("import-commit"));
    await waitFor(() => expect(document.activeElement?.id).toBe("import-notice"));
    const first = screen.getByTestId("import-notice").textContent;
    // Make the second conflict report the same two changes: the text is identical.
    screen.getByTestId("import-notice").blur();
    expect(document.activeElement?.id).not.toBe("import-notice");
    await user.click(screen.getByTestId("import-commit"));
    await waitFor(() => expect(document.activeElement?.id).toBe("import-notice"));
    expect(screen.getByTestId("import-notice").textContent).toBe(first);
  });

  it("links back to the imports list in every state", () => {
    for (const batch of [CHANGE_STAGED_BATCH, CHANGE_COMMITTED_BATCH, CHANGE_EXPIRED_BATCH]) {
      const { unmount } = render(
        <MemoryRouter>
          <ImportReviewPage
            actions={makeActions()}
            batch={batch}
            existingAccounts={[]}
            initialPreview={batch === CHANGE_STAGED_BATCH ? CHANGE_PREVIEW : null}
            now={NOW}
          />
        </MemoryRouter>,
      );
      expect(screen.getByRole("link", { name: /Back to imports/ }).getAttribute("href")).toBe(
        "/app/imports",
      );
      unmount();
    }
  });

  it("shows the changes that arrived after opening, keeps the person's ticks and saves nothing", async () => {
    const user = userEvent.setup();
    const err = new BackendError("client", "/imports/x/commit", 409);
    err.code = "import_changed";
    const c1 = CHANGE_ROWS.find((c) => c.ref === "c1");
    const actions = renderPage({
      actions: makeActions({
        commit: vi.fn().mockRejectedValueOnce(err).mockResolvedValue(CHANGE_COMMITTED_BATCH),
        preview: vi.fn(async () => ({
          ...changePreview([...CHANGE_ROWS, { ...c1, ref: "late", title: "Late entry" }]),
          version: 4,
        })),
      }),
    });
    await user.click(tick("c5"));
    await user.click(tick("c6"));
    await user.click(screen.getByTestId("import-commit"));
    expect((await screen.findByTestId("import-notice")).textContent).toContain(
      "More changes arrived after you opened this page, so nothing was saved. Check them, then save again.",
    );
    expect(tick("late").checked).toBe(true);
    expect(tick("c5").checked).toBe(false);
    await user.click(screen.getByTestId("import-commit"));
    expect(actions.commit).toHaveBeenLastCalledWith({ rows: ["c1", "c3", "late"] }, 4);
  });

  it("says a set still arriving cannot be saved yet, in the warning that was confirmed", async () => {
    const user = userEvent.setup();
    const err = new BackendError("client", "/imports/x/commit", 409);
    err.code = "import_still_arriving";
    const actions = renderPage({
      actions: makeActions({ commit: vi.fn().mockRejectedValue(err) }),
    });
    await user.click(screen.getByTestId("import-commit"));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete and save" }));
    expect(
      await within(dialog).findByText(
        "These changes are still arriving, so nothing was saved. Try again in a few minutes.",
      ),
    ).toBeDefined();
    expect(actions.preview).not.toHaveBeenCalled();
  });

  describe("Check again, while the app is still sending", () => {
    const [first, ...rest] = CHANGE_ROWS.filter((c) => c.status === "ready");
    const waiting = { ...changePreview(first ? [first] : []), stillArriving: true };

    it("says that more came, marks nothing silently and takes the focus there", async () => {
      const user = userEvent.setup();
      renderPage({
        initialPreview: waiting,
        actions: makeActions({
          preview: vi.fn(async () => ({
            ...changePreview(first ? [first, ...rest] : rest),
            version: 4,
          })),
        }),
      });
      await user.click(tick(first?.ref ?? ""));
      await user.click(screen.getByTestId("import-check-again"));
      expect((await screen.findByTestId("import-notice")).textContent).toContain(
        "More changes have arrived. Check them before you save.",
      );
      expect(document.activeElement?.id).toBe("import-notice");
      expect(tick(first?.ref ?? "").checked).toBe(false);
      expect(rest.some((c) => tick(c.ref).checked)).toBe(true);
    });

    it("says when a change shown can no longer be saved, though nothing new came", async () => {
      const user = userEvent.setup();
      renderPage({
        initialPreview: { ...CHANGE_PREVIEW, stillArriving: true },
        actions: makeActions({ preview: vi.fn(async () => CHANGE_PREVIEW_AFTER_CONFLICT) }),
      });
      await user.click(screen.getByTestId("import-check-again"));
      const notice = await screen.findByTestId("import-notice");
      expect(notice.textContent).toContain(
        "Some of these changes can no longer be saved. They are marked below.",
      );
      expect(screen.getByTestId("change-row-c5").textContent).toContain(
        "Changed since you opened this page",
      );
    });

    it("says when nothing new has come and it is still arriving", async () => {
      const user = userEvent.setup();
      renderPage({
        initialPreview: waiting,
        actions: makeActions({ preview: vi.fn(async () => waiting) }),
      });
      await user.click(screen.getByTestId("import-check-again"));
      expect((await screen.findByTestId("import-notice")).textContent).toContain(
        "Nothing new has arrived yet.",
      );
      expect(screen.getByTestId("import-check-again")).toBeDefined();
    });

    it("holds the ticks still while it looks, so none is undone", async () => {
      const user = userEvent.setup();
      const { promise, resolve } = Promise.withResolvers<typeof waiting>();
      renderPage({
        initialPreview: waiting,
        actions: makeActions({ preview: vi.fn(() => promise) }),
      });
      await user.click(screen.getByTestId("import-check-again"));
      expect(tick(first?.ref ?? "").disabled).toBe(true);
      resolve({ ...waiting, stillArriving: false });
      expect((await screen.findByTestId("import-notice")).textContent).toContain(
        "That is everything your assistant sent.",
      );
      expect(tick(first?.ref ?? "").disabled).toBe(false);
    });
  });

  it("lists every change that must be read alone, however many, with nothing to open first", () => {
    const edits = CHANGE_ROWS.filter((c) => c.ref === "c3").flatMap((edit) =>
      Array.from({ length: 12 }, (_, i) => ({ ...edit, ref: `e${i}` })),
    );
    expect(edits).toHaveLength(12);
    renderPage({ initialPreview: changePreview(edits) });
    for (const { ref } of edits) {
      expect(tick(ref).closest("details, [data-state='closed']")).toBeNull();
    }
    expect(screen.queryByRole("button", { name: /Show/ })).toBeNull();
  });
});

import {
  CHANGE_COMMITTED_BATCH,
  CHANGE_PREVIEW,
  CHANGE_STAGED_BATCH,
  COMMITTED_BATCH,
  EXISTING_ACCOUNTS,
  EXPIRED_BATCH,
  PREVIEW,
  previewFor,
  REVERTED_BATCH,
  STAGED_BATCH,
  DISCARDED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import type { ImportActions } from "../../useImportActions";
import { ImportReviewPage } from "./ImportReviewPage";
import type { ImportReviewPageProps } from "./ImportReviewPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const NOW = new Date("2026-11-14T10:00:00Z");

const makeActions = (over: Partial<ImportActions> = {}): ImportActions => ({
  preview: vi.fn(async (map) => previewFor(PREVIEW, map)),
  commit: vi.fn(async () => COMMITTED_BATCH),
  previewChanges: vi.fn(async () => CHANGE_PREVIEW),
  commitChanges: vi.fn(async () => CHANGE_COMMITTED_BATCH),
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
        batch={STAGED_BATCH}
        existingAccounts={EXISTING_ACCOUNTS}
        initialPreview={PREVIEW}
        now={NOW}
        {...props}
      />
    </MemoryRouter>,
  );
  return actions;
};

describe("ImportReviewPage", () => {
  it("shows the staged import with flagged rows unticked and nothing written", () => {
    const actions = renderPage();
    expect(screen.getByRole("heading", { name: "Review import" })).toBeDefined();
    expect(screen.getByText(/6 monthly balances for 2 accounts/)).toBeDefined();
    expect(screen.getByTestId("import-status").textContent).toMatch(
      /new balance.* unchanged.* This import expires in 6 days\.$/,
    );
    const tick = screen.getByTestId("import-tick-saver:2026-09") as HTMLInputElement;
    expect(tick.checked).toBe(false);
    expect(screen.getByTestId("import-plan").textContent).toBe(
      "3 new balances, 1 replaced, 1 unchanged, 1 skipped.",
    );
    expect(actions.preview).not.toHaveBeenCalled();
    expect(actions.commit).not.toHaveBeenCalled();
  });

  it("commits with the account map and only the ticked flagged rows", async () => {
    const user = userEvent.setup();
    const actions = renderPage();
    await user.click(screen.getByTestId("import-tick-saver:2026-09"));
    expect(screen.getByTestId("import-plan").textContent).toBe(
      "3 new balances, 2 replaced, 1 unchanged.",
    );
    await user.click(screen.getByTestId("import-commit"));
    expect(actions.commit).toHaveBeenCalledWith(
      { saver: EXISTING_ACCOUNTS[1]?.id, isa: null },
      ["saver:2026-09"],
      3,
    );
    expect(await screen.findByRole("heading", { name: "Import saved" })).toBeDefined();
    expect(document.activeElement?.id).toBe("import-result");
  });

  it("re-runs the dry run when an account is re-matched", async () => {
    const user = userEvent.setup();
    const actions = renderPage();
    await user.selectOptions(screen.getByTestId("import-map-isa"), EXISTING_ACCOUNTS[0]?.id);
    await waitFor(() =>
      expect(actions.preview).toHaveBeenCalledWith(
        { saver: EXISTING_ACCOUNTS[1]?.id, isa: EXISTING_ACCOUNTS[0]?.id },
        expect.any(AbortSignal),
      ),
    );
  });

  it("says it is updating, not the old counts, while the dry run is running again", async () => {
    const user = userEvent.setup();
    const { promise, resolve } = Promise.withResolvers<typeof PREVIEW>();
    renderPage({ actions: makeActions({ preview: vi.fn(() => promise) }) });
    await user.selectOptions(screen.getByTestId("import-map-isa"), EXISTING_ACCOUNTS[0]?.id);
    expect(screen.getByTestId("import-status").textContent).toBe(
      "Updating changes… This import expires in 6 days.",
    );
    resolve(PREVIEW);
    await waitFor(() =>
      expect(screen.getByTestId("import-status").textContent).toMatch(/^3 new balances/),
    );
  });

  it("does not offer an existing account already chosen for another row", () => {
    renderPage();
    const isa = screen.getByTestId("import-map-isa");
    const labels = within(isa)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(labels).not.toContain("Easy access saver (Saving)");
    expect(labels).toContain("Create a new account");
  });

  it("says why when the import adds a mortgage and that area is closed", async () => {
    const user = userEvent.setup();
    const closed = new BackendError("not-found", "/imports/x/commit", 404);
    closed.code = "feature_disabled";
    const commit = vi.fn().mockRejectedValue(closed);
    renderPage({
      actions: makeActions({ commit }),
      initialPreview: {
        ...PREVIEW,
        accounts: PREVIEW.accounts.map((a) => (a.ref === "isa" ? { ...a, type: "Mortgage" } : a)),
      },
    });
    await user.click(screen.getByTestId("import-commit"));
    expect((await screen.findByTestId("import-error")).textContent).toContain(
      "mortgages are not open to you in Flump yet",
    );
    cleanup();
    // The same refusal with no mortgage in it (imports closed) does not blame one.
    renderPage({ actions: makeActions({ commit }) });
    await user.click(screen.getByTestId("import-commit"));
    expect((await screen.findByTestId("import-error")).textContent).not.toContain("mortgage");
  });

  it("shows an error and stays on the review when the commit fails", async () => {
    const user = userEvent.setup();
    renderPage({
      actions: makeActions({
        commit: vi.fn(async () => {
          throw new Error("x");
        }),
      }),
    });
    await user.click(screen.getByTestId("import-commit"));
    expect((await screen.findByTestId("import-error")).textContent).toContain(
      "Nothing has changed",
    );
    expect(screen.getByRole("heading", { name: "Review import" })).toBeDefined();
  });

  it("undoes a saved import after confirmation", async () => {
    const user = userEvent.setup();
    const actions = renderPage({ batch: COMMITTED_BATCH, initialPreview: null });
    expect(
      screen.getByText(/3 new balances saved, 1 replaced, 1 unchanged, 1 skipped/),
    ).toBeDefined();
    await user.click(screen.getByTestId("import-undo"));
    await user.click(await screen.findByRole("button", { name: "Undo import" }));
    expect(actions.revert).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("heading", { name: "Import undone" })).toBeDefined();
    expect(screen.getByText("Import undone: 1 restored, 3 removed.")).toBeDefined();
    await waitFor(() => expect(document.activeElement?.id).toBe("import-result"));
    expect(screen.queryByTestId("import-undo")).toBeNull();
  });

  it("shows a change set in the change review, not the balances flow", () => {
    renderPage({ batch: CHANGE_STAGED_BATCH, initialPreview: CHANGE_PREVIEW });
    expect(screen.getByRole("heading", { level: 1, name: "Review changes" })).toBeDefined();
    expect(screen.getByTestId("change-review")).toBeDefined();
    expect(screen.queryByText("Review import")).toBeNull();
  });

  it("explains an expired import with no way to save it", () => {
    renderPage({ batch: EXPIRED_BATCH, initialPreview: null });
    expect(screen.getByText("This import has expired")).toBeDefined();
    expect(screen.queryByTestId("import-commit")).toBeNull();
  });

  it("shows rows that arrived after opening, keeps the chosen accounts and saves nothing", async () => {
    const user = userEvent.setup();
    const err = new BackendError("client", "/imports/x/commit", 409);
    err.code = "import_changed";
    const current = EXISTING_ACCOUNTS[0]?.id;
    const grown = {
      ...PREVIEW,
      version: 4,
      accounts: [
        ...PREVIEW.accounts,
        {
          ref: "late",
          name: "Current account",
          type: "Current",
          mappedAccountId: null,
          suggestedAccountId: current,
        },
      ],
    };
    const actions = makeActions({
      commit: vi.fn().mockRejectedValueOnce(err).mockResolvedValue(COMMITTED_BATCH),
      preview: vi.fn(async (map) => previewFor(grown, map)),
    });
    renderPage({ actions });
    await user.click(screen.getByTestId("import-commit"));
    const words =
      "More of this import arrived after you opened it, so nothing was saved. Check the new rows and figures, then save again.";
    expect((await screen.findByTestId("import-error")).textContent).toContain(words);
    const map = { saver: EXISTING_ACCOUNTS[1]?.id, isa: null, late: current };
    await waitFor(() => expect(actions.preview).toHaveBeenLastCalledWith(map, expect.anything()));
    await waitFor(() =>
      expect(screen.getByTestId<HTMLButtonElement>("import-commit").disabled).toBe(false),
    );
    expect(screen.getByTestId("import-error").textContent).toContain(words);
    await user.click(screen.getByTestId("import-commit"));
    expect(actions.commit).toHaveBeenLastCalledWith(map, [], 4);
  });

  it("says an import still arriving cannot be saved yet", async () => {
    const user = userEvent.setup();
    const err = new BackendError("client", "/imports/x/commit", 409);
    err.code = "import_still_arriving";
    const actions = renderPage({
      actions: makeActions({ commit: vi.fn().mockRejectedValue(err) }),
    });
    await user.click(screen.getByTestId("import-commit"));
    expect((await screen.findByTestId("import-error")).textContent).toContain(
      "This import is still arriving, so nothing was saved. Try again in a few minutes.",
    );
    expect(actions.preview).not.toHaveBeenCalled();
  });

  it("says when a changed match brings in rows that arrived, and drops a tick whose figure moved", async () => {
    const user = userEvent.setup();
    const grown = {
      ...PREVIEW,
      version: 4,
      rows: PREVIEW.rows.map((r) => (r.needsTick ? { ...r, value: r.value + 5000 } : r)),
    };
    const actions = renderPage({
      actions: makeActions({ preview: vi.fn(async (map) => previewFor(grown, map)) }),
    });
    await user.click(screen.getByRole("checkbox"));
    await user.selectOptions(screen.getByTestId("import-map-isa"), EXISTING_ACCOUNTS[0]?.id);
    expect((await screen.findByTestId("import-error")).textContent).toContain(
      "More of this import has arrived. Check the new rows and figures before you save.",
    );
    expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(false);
    await user.click(screen.getByTestId("import-commit"));
    expect(actions.commit).toHaveBeenLastCalledWith(expect.anything(), [], 4);
  });

  it("cannot be saved when the changes for a new match could not be loaded", async () => {
    const user = userEvent.setup();
    renderPage({ actions: makeActions({ preview: vi.fn().mockRejectedValue(new Error("x")) }) });
    await user.selectOptions(screen.getByTestId("import-map-isa"), EXISTING_ACCOUNTS[0]?.id);
    await screen.findByTestId("import-error");
    expect(screen.getByTestId<HTMLButtonElement>("import-commit").disabled).toBe(true);
  });

  it("checks again on opening when the first check missed an account that had just arrived", async () => {
    const late = {
      ref: "late",
      name: "Current account",
      type: "Current",
      mappedAccountId: null,
      suggestedAccountId: EXISTING_ACCOUNTS[0]?.id,
    };
    const raced = { ...PREVIEW, accounts: [...PREVIEW.accounts, late] };
    const actions = renderPage({
      initialPreview: raced,
      actions: makeActions({ preview: vi.fn(async (map) => previewFor(raced, map)) }),
    });
    await waitFor(() =>
      expect(actions.preview).toHaveBeenCalledWith(
        expect.objectContaining({ late: EXISTING_ACCOUNTS[0]?.id }),
        expect.anything(),
      ),
    );
  });
});

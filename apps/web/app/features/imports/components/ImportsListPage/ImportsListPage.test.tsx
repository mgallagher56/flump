import {
  BATCH_LIST,
  CHANGE_COMMITTED_BATCH,
  CHANGE_STAGED_BATCH,
  DISCARDED_BATCH,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ImportsListPage } from "./ImportsListPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderList = (batches = BATCH_LIST) => {
  const onDiscard = vi.fn(async () => DISCARDED_BATCH);
  render(
    <MemoryRouter>
      <ImportsListPage batches={batches} onDiscard={onDiscard} />
    </MemoryRouter>,
  );
  return onDiscard;
};

describe("ImportsListPage", () => {
  it("lists each import with its status, outcome and a link to it", () => {
    renderList();
    expect(screen.getAllByText("Ready to review").length).toBeGreaterThan(0);
    expect(screen.getByText("6 monthly balances to review")).toBeDefined();
    expect(screen.getByText("4 saved")).toBeDefined();
    expect(screen.getByText("Cleared without saving")).toBeDefined();
    const review = screen.getByTestId(`import-open-${BATCH_LIST[0]?.batchId}`);
    expect(review.getAttribute("href")).toBe(`/app/imports/${BATCH_LIST[0]?.batchId}`);
    // Each names what it is about in its link, so two alike can be told apart.
    expect(review.textContent).toBe(
      "Review: Easy access saver and Stocks ISA, August 2026 to October 2026",
    );
    expect(screen.getByRole("link", { name: /Stocks ISA, October 2026$/ })).toBeDefined();
  });

  it("counts a change set by its changes, not by balances", () => {
    renderList([
      CHANGE_STAGED_BATCH,
      { ...CHANGE_COMMITTED_BATCH, batchId: "b0000000-0000-4000-8000-000000000011" },
    ]);
    // 2 adds + 2 edits + 3 deletes staged; 4 saved at commit.
    expect(screen.getByText("7 changes to review")).toBeDefined();
    expect(screen.getByText("4 saved")).toBeDefined();
  });

  it("says which changes a waiting change set holds", () => {
    renderList([{ ...CHANGE_STAGED_BATCH, changeKinds: [{ kind: "work_log", count: 7 }] }]);
    expect(screen.getByRole("link", { name: "Review: 7 work log entries" })).toBeDefined();
  });

  it("discards a waiting import only once confirmed, and offers it on no other", async () => {
    const user = userEvent.setup();
    const onDiscard = renderList();
    await user.click(screen.getByRole("button", { name: /^Discard/ }));
    expect(onDiscard).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Discard import" }));
    expect(onDiscard).toHaveBeenCalledWith(BATCH_LIST[0]?.batchId);
    // The button goes with the import, so the row's link takes the focus and the outcome is read.
    await waitFor(() =>
      expect(screen.getByTestId("imports-said").textContent).toMatch(
        /^You discarded this import: Easy access saver/,
      ),
    );
    await waitFor(() =>
      expect(document.activeElement?.id).toBe(`import-open-${BATCH_LIST[0]?.batchId}`),
    );
  });

  it("calls a discarded import discarded, not expired", () => {
    renderList([DISCARDED_BATCH]);
    expect(within(screen.getByRole("table")).getByText("Discarded")).toBeDefined();
    expect(within(screen.getByRole("table")).queryByText("Expired")).toBeNull();
  });

  it("filters by status, a discarded import apart from an expired one", async () => {
    renderList([
      ...BATCH_LIST,
      { ...DISCARDED_BATCH, batchId: "b0000000-0000-4000-8000-000000000099" },
    ]);
    const filter = screen.getByRole("combobox", { name: "Status" });
    expect([...filter.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "All statuses",
      "Ready to review",
      "Saved",
      "Undone",
      "Expired",
      "Discarded",
    ]);
    await userEvent.selectOptions(filter, "Discarded");
    const table = within(screen.getByRole("table"));
    expect(table.getAllByTestId(/^import-open-/)).toHaveLength(1);
    expect(table.getByText("Discarded")).toBeDefined();
  });

  it("shows an empty state with no imports", () => {
    renderList([]);
    expect(screen.getByText("No imports yet")).toBeDefined();
  });

  it("puts more than 8 imports in a drawer", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({
      ...STAGED_BATCH,
      batchId: `b0000000-0000-4000-8000-00000000001${i}`,
    }));
    renderList(many);
    expect(screen.getByText("All imports")).toBeDefined();
  });
});

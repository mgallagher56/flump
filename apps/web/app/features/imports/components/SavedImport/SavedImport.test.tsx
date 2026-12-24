import { CHANGE_COMMITTED_BATCH, COMMITTED_BATCH } from "@flump/finance-engine/imports-fixtures";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { SavedImport } from "./SavedImport";
import type { SavedImportProps } from "./SavedImport";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderSaved = (props: Partial<SavedImportProps> = {}) => {
  const onUndo = vi.fn(async () => {});
  render(
    <MemoryRouter>
      <SavedImport
        batch={COMMITTED_BATCH}
        now={new Date("2026-12-10T12:00:00Z")}
        onUndo={onUndo}
        resultRef={null}
        {...props}
      />
    </MemoryRouter>,
  );
  return onUndo;
};

describe("SavedImport", () => {
  it("names the new accounts a save made when it brought no balances", () => {
    const counts = { ...COMMITTED_BATCH.counts, accounts: 2, new: 0, overwrite: 0 };
    renderSaved({ batch: { ...COMMITTED_BATCH, counts: { ...counts, unchanged: 0, skipped: 0 } } });
    expect(screen.getByRole("status").textContent).toBe("2 new accounts created.");
  });

  it("undoes only once confirmed, and stays open with the reason when it fails", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn(async () => {
      throw new Error("x");
    });
    renderSaved({ onUndo });
    await user.click(screen.getByTestId("import-undo"));
    expect(onUndo).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Undo import" }));
    expect(await screen.findByText(/could not be undone/)).toBeDefined();
  });

  it("offers no undo for changes once their last day has passed", () => {
    renderSaved({ batch: CHANGE_COMMITTED_BATCH, now: new Date("2028-01-01T12:00:00Z") });
    expect(screen.queryByTestId("import-undo")).toBeNull();
  });
});

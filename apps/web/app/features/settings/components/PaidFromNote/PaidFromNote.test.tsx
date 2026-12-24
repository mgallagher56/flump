import type { SavedPayChange } from "@flump/finance-engine";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PaidFromNote } from "./PaidFromNote";

const { changePay, MovedOn } = vi.hoisted(() => ({
  changePay: vi.fn(),
  MovedOn: class extends Error {},
}));
vi.mock("~/services/payHistory", () => ({ changePay, PayHistoryMovedOnError: MovedOn }));

const row = (over: Partial<SavedPayChange>): SavedPayChange => ({
  id: "now",
  kind: "salary",
  amount: 45_000,
  startMonth: "2026-12",
  current: true,
  createdAt: "2026-12-10T09:00:00.000Z",
  updatedAt: "2026-12-10T09:00:00.000Z",
  ...over,
});
const EARLIER = row({ id: "then", amount: 41_000, startMonth: "2024-04", current: false });

const setup = (entries: Array<SavedPayChange>, added = true) => {
  const onMovedOn = vi.fn();
  render(
    <PaidFromNote added={added} entries={entries} thisMonth="2026-12" onMovedOn={onMovedOn} />,
  );
  return onMovedOn;
};

const mistake = () => screen.queryByRole("button", { name: "I was fixing a mistake" });

describe("<PaidFromNote />", () => {
  beforeEach(() => {
    changePay.mockReset().mockResolvedValue([]);
  });

  it("saves the month the new pay began", async () => {
    setup([EARLIER, row({})]);
    fireEvent.change(screen.getByLabelText("Paid from, month"), { target: { value: "09" } });
    fireEvent.click(screen.getByRole("button", { name: "Save month" }));
    const status = screen.getByTestId("paid-from-status");
    await waitFor(() => expect(status.textContent).toBe("Month saved."));
    expect(document.activeElement).toBe(status);
    expect(changePay).toHaveBeenCalledWith(row({}), { startMonth: "2026-09" });
  });

  it("refuses a month before the earlier pay began", () => {
    setup([EARLIER, row({})]);
    fireEvent.change(screen.getByLabelText("Paid from, year"), { target: { value: "2023" } });
    fireEvent.click(screen.getByRole("button", { name: "Save month" }));
    expect(screen.getByText("Choose a month after your earlier pay began.")).toBeDefined();
    expect(screen.getByLabelText("Paid from, month").getAttribute("aria-invalid")).toBe("true");
    expect(changePay).not.toHaveBeenCalled();
  });

  it("puts a mistake right", async () => {
    setup([EARLIER, row({})]);
    fireEvent.click(screen.getByRole("button", { name: "I was fixing a mistake" }));
    expect(await screen.findByText(/^Put right/)).toBeDefined();
    expect(changePay).toHaveBeenCalledWith(row({}), { correction: true });
  });

  it("offers that only for a change just made, with pay before it", () => {
    setup([row({})]);
    expect(mistake()).toBeNull();
    setup([EARLIER, row({})], false);
    expect(mistake()).toBeNull();
  });

  it("asks afresh when the history changed elsewhere, and says when a save failed", async () => {
    const onMovedOn = setup([EARLIER, row({})]);
    changePay.mockRejectedValueOnce(new Error("Try again."));
    fireEvent.click(screen.getByRole("button", { name: "Save month" }));
    expect(await screen.findByText("Try again.")).toBeDefined();
    expect(onMovedOn).not.toHaveBeenCalled();
    changePay.mockRejectedValueOnce(new MovedOn());
    fireEvent.click(screen.getByRole("button", { name: "Save month" }));
    await vi.waitFor(() => expect(onMovedOn).toHaveBeenCalledOnce());
  });
});

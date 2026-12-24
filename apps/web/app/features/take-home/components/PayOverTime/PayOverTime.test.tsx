import type { SavedPay, SavedPayChange } from "@flump/finance-engine";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { paid, THREE_SALARIES } from "../../payHistory.fixtures";
import { PayOverTime } from "./PayOverTime";

const { requests, MovedOn } = vi.hoisted(() => ({
  requests: { addPay: vi.fn(), changePay: vi.fn(), removePay: vi.fn() },
  MovedOn: class extends Error {},
}));
vi.mock("~/services/payHistory", () => ({ ...requests, PayHistoryMovedOnError: MovedOn }));

const HELD: SavedPay = { kind: "salary", amount: 45_000 };

const setup = (
  entries: Array<SavedPayChange> | null = THREE_SALARIES,
  held: SavedPay | null = HELD,
) => {
  const onChanged = vi.fn(async () => undefined);
  const { container } = render(
    <PayOverTime entries={entries} held={held} thisMonth="2026-12" ukRules onChanged={onChanged} />,
  );
  return { container, onChanged };
};

const pickMonth = (label: string, month: string, year: string) => {
  fireEvent.change(screen.getByLabelText(`${label}, month`), { target: { value: month } });
  fireEvent.change(screen.getByLabelText(`${label}, year`), { target: { value: year } });
};

describe("<PayOverTime />", () => {
  beforeEach(() => {
    for (const request of Object.values(requests)) {
      request.mockReset().mockResolvedValue([]);
    }
  });

  it("leads with the pay held now, then the line and its list", () => {
    const { container } = setup();
    expect(screen.getByText("£45,000 a year since April 2026")).toBeDefined();
    expect(screen.getByText("Up from £41,000.")).toBeDefined();
    expect(container.querySelector("#pay-line")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show and edit each change" }));
    const rows = within(screen.getByTestId("pay-history-rows")).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("From Apr 2026£45,000 a year"),
      expect.stringContaining("From Apr 2024£41,000 a year"),
      expect.stringContaining("From Apr 2022£36,000 a year"),
    ]);
  });

  it("says when the history could not be read, with a way to try again and none to add", async () => {
    const { onChanged } = setup(null);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
    expect(screen.getByText(/We could not load your pay over time/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Add earlier pay" })).toBeNull();
  });

  it("shows nothing with no pay held and none saved", () => {
    expect(setup([], null).container.textContent).toBe("");
  });

  it("asks when the pay held began before adding earlier pay", async () => {
    const { onChanged } = setup([paid(null, 45_000, { current: true })]);
    fireEvent.click(screen.getByRole("button", { name: "Add earlier pay" }));
    pickMonth("When your £45,000 a year began", "04", "2026");
    fireEvent.change(screen.getByTestId("pay-history-amount"), { target: { value: "41000" } });
    pickMonth("Paid from", "04", "2024");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(requests.addPay).toHaveBeenCalledWith({
        kind: "salary",
        amount: 41_000,
        startMonth: "2024-04",
      }),
    );
    expect(requests.changePay).toHaveBeenCalledWith(expect.objectContaining({ id: "45000" }), {
      startMonth: "2026-04",
    });
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("changes only the month of the pay held now", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Show and edit each change" }));
    fireEvent.click(screen.getByTestId("edit-pay-45000"));
    expect(screen.queryByTestId("pay-history-amount")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    pickMonth("Paid from", "06", "2026");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(requests.changePay).toHaveBeenCalledWith(expect.objectContaining({ id: "45000" }), {
        startMonth: "2026-06",
      }),
    );
  });

  it("keeps the form open with the reason when a save is refused", async () => {
    requests.changePay.mockRejectedValue(new Error("Nothing has changed."));
    const { onChanged } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Show and edit each change" }));
    fireEvent.click(screen.getByTestId("edit-pay-41000"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Nothing has changed.")).toBeDefined();
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("closes the form when the pay had changed elsewhere, and says so by the list", async () => {
    requests.changePay.mockRejectedValue(new MovedOn());
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Show and edit each change" }));
    fireEvent.click(screen.getByTestId("edit-pay-41000"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/^This was changed somewhere else/)).toBeDefined();
    await waitFor(() => expect(screen.queryByTestId("pay-history-amount")).toBeNull());
  });

  it("says what was saved when only the month was", async () => {
    requests.addPay.mockRejectedValue(new Error("Nothing has changed."));
    setup([paid(null, 45_000, { current: true })]);
    fireEvent.click(screen.getByRole("button", { name: "Add earlier pay" }));
    pickMonth("When your £45,000 a year began", "04", "2026");
    fireEvent.change(screen.getByTestId("pay-history-amount"), { target: { value: "41000" } });
    pickMonth("Paid from", "04", "2024");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText("The month is saved, but your earlier pay is not. Try again."),
    ).toBeDefined();
  });

  it("removes earlier pay once confirmed", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Show and edit each change" }));
    fireEvent.click(screen.getByTestId("edit-pay-41000"));
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(requests.removePay).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Remove pay" }));
    await waitFor(() => expect(requests.removePay).toHaveBeenCalledWith("41000"));
  });
});

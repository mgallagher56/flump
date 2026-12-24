import { selectPayHistory } from "@flump/finance-engine";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { THREE_SALARIES } from "../../payHistory.fixtures";
import { PayHistoryDialog } from "./PayHistoryDialog";

const fill = (amount: string, month: string, year: string) => {
  fireEvent.change(screen.getByTestId("pay-history-amount"), { target: { value: amount } });
  fireEvent.change(screen.getByLabelText("Paid from, month"), { target: { value: month } });
  fireEvent.change(screen.getByLabelText("Paid from, year"), { target: { value: year } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
};

const setup = (ukRules = true) => {
  const onSave = vi.fn(async () => undefined);
  const onClose = vi.fn();
  render(
    <PayHistoryDialog
      page={selectPayHistory(THREE_SALARIES, { kind: "salary", amount: 45_000 }, "2026-12")}
      target="new"
      thisMonth="2026-12"
      ukRules={ukRules}
      onClose={onClose}
      onRemove={vi.fn()}
      onSave={onSave}
    />,
  );
  return { onSave, onClose };
};

describe("<PayHistoryDialog />", () => {
  it("asks for an amount and a month before it saves", () => {
    const { onSave } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter what you were paid.")).toBeDefined();
    expect(screen.getByText("Choose a month.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("refuses a month another pay began in", () => {
    const { onSave } = setup();
    fill("38000", "04", "2024");
    expect(screen.getByText(/You already have pay saved from this month/)).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("refuses an hourly rate no one is paid", () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByTestId("pay-history-kind"), { target: { value: "hourly" } });
    fill("2000000", "04", "2023");
    expect(screen.getByText("Enter a lower amount.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves and closes", async () => {
    const { onSave, onClose } = setup();
    fill("38000", "04", "2023");
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledWith("new", {
      pay: { kind: "salary", amount: 38_000 },
      month: "2023-04",
      neededMonth: null,
    });
  });

  it("asks only for take-home pay outside the UK", () => {
    setup(false);
    expect(screen.queryByTestId("pay-history-kind")).toBeNull();
    expect(screen.getByLabelText(/Take-home pay, a month/)).toBeDefined();
  });
});

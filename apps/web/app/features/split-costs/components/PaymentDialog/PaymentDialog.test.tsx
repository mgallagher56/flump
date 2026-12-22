import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { IDLE, LISBON, PRIYA, SAM, TODAY, TOM } from "../../splitCosts.fixtures";
import { PaymentDialog } from "./PaymentDialog";
import type { PaymentDialogProps } from "./PaymentDialog";

const show = (draft: PaymentDialogProps["draft"]) => {
  const onSave = vi.fn<PaymentDialogProps["onSave"]>();
  render(
    <PaymentDialog
      currency="EUR"
      draft={draft}
      people={LISBON.people}
      state={IDLE}
      today={TODAY}
      onCancel={vi.fn()}
      onSave={onSave}
    />,
  );
  return { onSave, user: userEvent.setup() };
};
const save = () => screen.getByRole("button", { name: "Save" });

describe("PaymentDialog", () => {
  it("records part of what is owed", async () => {
    const { onSave, user } = show({ from: TOM, to: SAM, amount: 30 });
    const amount = screen.getByRole("textbox", { name: "Amount" });
    await user.clear(amount);
    await user.type(amount, "12.5");
    await user.click(save());
    expect(onSave).toHaveBeenCalledWith({
      from: TOM,
      to: SAM,
      amount: 12.5,
      date: TODAY,
    });
  });

  it("needs an amount and two different people", async () => {
    const { onSave, user } = show({ from: SAM, to: SAM, amount: null });
    await user.click(save());
    expect(screen.getByText("Choose two different people.")).toBeDefined();
    expect(screen.getByText("Enter an amount above zero, such as 12.50.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByRole("combobox", { name: "Who was paid?" }), PRIYA);
    expect(screen.queryByText("Choose two different people.")).toBeNull();
  });
});

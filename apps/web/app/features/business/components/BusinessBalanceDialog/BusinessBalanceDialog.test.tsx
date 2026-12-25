import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { IDLE, TODAY } from "../../business.fixtures";
import { BusinessBalanceDialog } from "./BusinessBalanceDialog";
import type { BusinessBalanceDialogProps } from "./BusinessBalanceDialog";

const show = (balance: BusinessBalanceDialogProps["balance"] = null) => {
  const onSave = vi.fn<BusinessBalanceDialogProps["onSave"]>();
  render(
    <BusinessBalanceDialog
      open
      balance={balance}
      formKey="a"
      state={IDLE}
      today={TODAY}
      onCancel={vi.fn<() => void>()}
      onSave={onSave}
    />,
  );
  return { onSave, user: userEvent.setup() };
};
const amount = () => screen.getByRole("textbox", { name: "Balance" });
const date = () => screen.getByLabelText(/^At the end of/);
const save = () => screen.getByRole("button", { name: "Save" });

describe("BusinessBalanceDialog", () => {
  it("takes nought and an overdrawn balance, and nothing dated ahead", async () => {
    const { onSave, user } = show();
    expect(screen.queryByRole("button", { name: "Remove balance" })).toBeNull();
    await user.click(save());
    expect(screen.getByText("Enter the balance.")).toBeDefined();
    await user.type(amount(), "-12.34");
    fireEvent.change(date(), { target: { value: "2026-12-23" } });
    await user.click(save());
    expect(screen.getByText("Enter today's date or an earlier one.")).toBeDefined();
    fireEvent.change(date(), { target: { value: "" } });
    await user.click(save());
    expect(screen.getByText("Enter the full date of the balance.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(date(), { target: { value: TODAY } });
    await user.click(save());
    expect(onSave).toHaveBeenLastCalledWith({ amount: -12.34, date: TODAY });
    await user.clear(amount());
    await user.type(amount(), "0");
    await user.click(save());
    expect(onSave).toHaveBeenLastCalledWith({ amount: 0, date: TODAY });
  });

  it("can take the balance away", async () => {
    const { onSave, user } = show({ amount: 1000, date: "2026-12-01" });
    await user.click(screen.getByRole("button", { name: "Remove balance" }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith(null);
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME, IDLE, TODAY } from "../../business.fixtures";
import { BusinessMoneyInDialog } from "./BusinessMoneyInDialog";
import type { BusinessMoneyInDialogProps } from "./BusinessMoneyInDialog";

const show = (moneyIn: BusinessMoneyInDialogProps["moneyIn"] = "new") => {
  const onSave = vi.fn<BusinessMoneyInDialogProps["onSave"]>();
  render(
    <BusinessMoneyInDialog
      open
      formKey="a"
      moneyIn={moneyIn}
      state={IDLE}
      today={TODAY}
      onCancel={vi.fn<() => void>()}
      onDelete={vi.fn<() => void>()}
      onSave={onSave}
    />,
  );
  return { onSave, user: userEvent.setup() };
};
const field = (name: string) => screen.getByRole("textbox", { name });
const save = () => screen.getByRole("button", { name: "Save" });

describe("BusinessMoneyInDialog", () => {
  it("needs what it was for, an amount above zero and a date", async () => {
    const { onSave, user } = show();
    fireEvent.change(screen.getByLabelText(/^Date it came in/), { target: { value: "" } });
    await user.type(field("Amount"), "0");
    await user.click(save());
    for (const line of [
      "Enter what it was for.",
      "Enter an amount above zero, such as 12.50.",
      "Enter the full date it came in.",
    ]) {
      expect(screen.getByText(line)).toBeDefined();
    }
    expect(onSave).not.toHaveBeenCalled();
  });

  it("starts as a sale today", async () => {
    const { onSave, user } = show();
    await user.type(field("What was it for?"), " December sales ");
    await user.type(field("Amount"), "20.50");
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      name: "December sales",
      amount: 20.5,
      receivedOn: TODAY,
      kind: "sales",
      notes: null,
    });
  });

  it("changes what is saved, and its kind", async () => {
    const { onSave, user } = show(ACME.moneyIn[0]);
    expect(field("Amount")).toHaveProperty("value", "500");
    await user.selectOptions(screen.getByRole("combobox"), "Something else");
    await user.click(save());
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ amount: 500, kind: "other" });
  });
});

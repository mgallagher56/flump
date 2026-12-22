import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME, IDLE } from "../../business.fixtures";
import { BusinessCostDialog } from "./BusinessCostDialog";
import type { BusinessCostDialogProps } from "./BusinessCostDialog";

const show = (cost: BusinessCostDialogProps["cost"] = "new") => {
  const onSave = vi.fn<BusinessCostDialogProps["onSave"]>();
  render(
    <BusinessCostDialog
      open
      cost={cost}
      currency="GBP"
      formKey="a"
      state={IDLE}
      onCancel={vi.fn<() => void>()}
      onDelete={vi.fn<() => void>()}
      onSave={onSave}
    />,
  );
  return { onSave, user: userEvent.setup() };
};
const field = (name: string) => screen.getByRole("textbox", { name });
const pick = (name: string) => screen.getByRole("combobox", { name });
const save = () => screen.getByRole("button", { name: "Save" });

describe("BusinessCostDialog", () => {
  it("needs a name and an amount, and goes to the first one missing", async () => {
    const { onSave, user } = show();
    await user.click(save());
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Enter what it is.")).toBeDefined();
    expect(screen.getByText("Enter an amount above zero, such as 12.50.")).toBeDefined();
    expect(document.activeElement).toBe(field("What is it?"));
  });

  it("saves a monthly, active cost from a name and an amount", async () => {
    const { onSave, user } = show();
    await user.type(field("What is it?"), " Domain ");
    await user.type(field("Amount"), "5");
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      name: "Domain",
      paidTo: null,
      amount: 5,
      original: null,
      frequency: "monthly",
      status: "active",
      dueDate: null,
      sharePercent: null,
      notes: null,
    });
  });

  it("takes no amount for pay as you go, whatever the currency", async () => {
    const { onSave, user } = show();
    await user.type(field("What is it?"), "Usage");
    await user.selectOptions(pick("How often is it paid?"), "Pay as you go");
    await user.selectOptions(pick("Currency"), "USD");
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ frequency: "as-you-go", amount: null, original: null }),
    );
  });

  it("turns a price in another currency into yours at the typed rate", async () => {
    const { onSave, user } = show();
    await user.type(field("What is it?"), "App store");
    await user.type(field("Amount"), "99");
    await user.selectOptions(pick("Currency"), "USD");
    await user.click(save());
    expect(onSave).not.toHaveBeenCalled();
    await user.type(field("USD for 1 GBP"), "1.32");
    expect(screen.getByText("That is £75.00.")).toBeDefined();
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        amount: 75,
        original: { amount: 99, currency: "USD", rate: 1.32 },
      }),
    );
  });

  it.each(["0", "100", "50.5"])("refuses a share of %s", async (share) => {
    const { onSave, user } = show(ACME.costs[0]);
    await user.type(field("Share for the business"), share);
    await user.click(save());
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter a whole number from 1 to 99/)).toBeDefined();
  });

  it("opens an edit on what is saved, and saves it unchanged", async () => {
    for (const cost of ACME.costs.slice(1, 5)) {
      const { id: _id, createdAt: _made, updatedAt: _version, ...fields } = cost;
      const { onSave, user } = show(cost);
      await user.click(save());
      expect(onSave).toHaveBeenCalledExactlyOnceWith(fields);
      cleanup();
    }
  });
});

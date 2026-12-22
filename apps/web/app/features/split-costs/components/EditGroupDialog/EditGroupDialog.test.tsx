import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { IDLE } from "../../splitCosts.fixtures";
import { EditGroupDialog } from "./EditGroupDialog";
import type { EditGroupDialogProps } from "./EditGroupDialog";

const show = (canChangeCurrency: boolean) => {
  const onSave = vi.fn<EditGroupDialogProps["onSave"]>();
  render(
    <EditGroupDialog
      open
      canChangeCurrency={canChangeCurrency}
      currency="GBP"
      formKey="1"
      name="Lisbon"
      state={IDLE}
      onCancel={vi.fn()}
      onSave={onSave}
    />,
  );
  return { onSave, user: userEvent.setup() };
};
const save = () => screen.getByRole("button", { name: "Save" });

describe("EditGroupDialog", () => {
  it("changes the name and, before the first cost, the currency", async () => {
    const { onSave, user } = show(true);
    await user.clear(screen.getByRole("textbox", { name: "Group name" }));
    await user.click(save());
    expect(screen.getByText("Enter a name for the group.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    await user.type(screen.getByRole("textbox", { name: "Group name" }), "Porto");
    await user.selectOptions(screen.getByRole("combobox", { name: "Currency" }), "EUR");
    await user.click(save());
    expect(onSave).toHaveBeenCalledWith({ name: "Porto", currency: "EUR" });
  });

  it("offers no currency once there are costs, and sends none", async () => {
    const { onSave, user } = show(false);
    expect(screen.queryByRole("combobox")).toBeNull();
    await user.click(save());
    expect(onSave).toHaveBeenCalledWith({ name: "Lisbon" });
  });
});

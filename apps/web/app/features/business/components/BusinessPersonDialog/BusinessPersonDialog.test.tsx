import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { IDLE, PEOPLE } from "../../business.fixtures";
import { BusinessPersonDialog } from "./BusinessPersonDialog";
import type { BusinessPersonDialogProps } from "./BusinessPersonDialog";

const show = (over: Partial<BusinessPersonDialogProps> = {}) => {
  const onSave = vi.fn<BusinessPersonDialogProps["onSave"]>();
  const onDelete = vi.fn<() => void>();
  render(
    <BusinessPersonDialog
      open
      formKey="a"
      person="new"
      state={IDLE}
      onCancel={vi.fn<() => void>()}
      onDelete={onDelete}
      onSave={onSave}
      {...over}
    />,
  );
  return { onSave, onDelete, user: userEvent.setup() };
};
const press = (name: string) => screen.getByRole("button", { name });

describe("BusinessPersonDialog", () => {
  it("needs a name, and says what each role can do", async () => {
    const { user, onSave } = show();
    await user.click(press("Save"));
    expect(screen.getByText("Enter a name.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/and rename the business\./)).toBeDefined();
    await user.type(screen.getByRole("textbox"), " Lee ");
    await user.selectOptions(screen.getByRole("combobox"), "Bookkeeper");
    expect(screen.queryByText(/and rename the business\./)).toBeNull();
    await user.click(press("Save"));
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ name: "Lee", role: "bookkeeper" });
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("starts from the person, who can be removed", async () => {
    const { user, onSave, onDelete } = show({
      person: PEOPLE[1],
      state: { ...IDLE, error: "Refused" },
    });
    expect(screen.getByText("Refused")).toBeDefined();
    await user.click(press("Save"));
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ name: "Sam", role: "bookkeeper" });
    await user.click(press("Remove"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

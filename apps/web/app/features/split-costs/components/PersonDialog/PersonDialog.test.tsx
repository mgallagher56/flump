import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { IDLE, LISBON } from "../../splitCosts.fixtures";
import { PersonDialog } from "./PersonDialog";
import type { PersonDialogProps } from "./PersonDialog";

const [SAM_ROW, PRIYA_ROW] = LISBON.people;

const show = (props: Partial<PersonDialogProps>) => {
  const calls = {
    onAdd: vi.fn<PersonDialogProps["onAdd"]>(),
    onSave: vi.fn<PersonDialogProps["onSave"]>(),
    onRemove: vi.fn<PersonDialogProps["onRemove"]>(),
  };
  render(
    <PersonDialog
      canRemove={false}
      formKey="new"
      isYou={false}
      person="new"
      state={IDLE}
      onCancel={vi.fn()}
      {...calls}
      {...props}
    />,
  );
  return { ...calls, user: userEvent.setup() };
};
const name = () => screen.getByRole("textbox", { name: "Name" });
const save = () => screen.getByRole("button", { name: "Save" });

describe("PersonDialog", () => {
  it("adds someone by name alone", async () => {
    const { onAdd, user } = show({});
    await user.click(save());
    expect(screen.getByText("Enter a name.")).toBeDefined();
    expect(onAdd).not.toHaveBeenCalled();
    await user.type(name(), " Jo ");
    await user.click(save());
    expect(onAdd).toHaveBeenCalledWith({ id: expect.any(String), name: "Jo" });
  });

  it("renames someone or marks them as left, and removes them only when that is possible", async () => {
    const { onSave, user } = show({ person: PRIYA_ROW });
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "They have left the group" }));
    await user.click(save());
    expect(onSave).toHaveBeenCalledWith({ name: "Priya", hasLeft: true });
  });

  it("removes a name added by mistake", async () => {
    const { onRemove, user } = show({ person: PRIYA_ROW, canRemove: true });
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it("lets the reader change only their own name", async () => {
    const { onSave, user } = show({ person: SAM_ROW, isYou: true });
    expect(screen.queryByRole("checkbox")).toBeNull();
    await user.type(name(), "my");
    await user.click(save());
    expect(onSave).toHaveBeenCalledWith({ name: "Sammy" });
  });
});

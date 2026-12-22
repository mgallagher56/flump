import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { IDLE } from "../../business.fixtures";
import { BusinessNameDialog } from "./BusinessNameDialog";
import type { BusinessNameDialogProps } from "./BusinessNameDialog";

const show = (name: string | null) => {
  const onSave = vi.fn<BusinessNameDialogProps["onSave"]>();
  render(
    <BusinessNameDialog
      open
      formKey="a"
      name={name}
      state={IDLE}
      onCancel={vi.fn<() => void>()}
      onSave={onSave}
    />,
  );
  return { onSave, user: userEvent.setup() };
};
const field = () => screen.getByRole("textbox", { name: "Business name" });

describe("BusinessNameDialog", () => {
  it("asks for a name before it saves", async () => {
    const { onSave, user } = show(null);
    expect(screen.getByRole("dialog", { name: "Name your business" })).toBeDefined();
    await user.type(field(), "  ");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a name for the business.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("renames from the saved name", async () => {
    const { onSave, user } = show("Acme");
    expect(screen.getByRole("dialog", { name: "Edit business name" })).toBeDefined();
    await user.type(field(), " Ltd ");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith("Acme Ltd");
  });
});

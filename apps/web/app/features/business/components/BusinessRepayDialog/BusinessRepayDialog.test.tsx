import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vite-plus/test";
import { IDLE, TODAY } from "../../business.fixtures";
import { BusinessRepayDialog } from "./BusinessRepayDialog";

it("says what is marked, and needs a date", async () => {
  const user = userEvent.setup();
  const onSave = vi.fn();
  render(
    <BusinessRepayDialog
      open
      formKey="a"
      owed="£604.60 for 2 payments"
      state={{ ...IDLE, error: "Refused" }}
      today={TODAY}
      onCancel={vi.fn()}
      onSave={onSave}
    />,
  );
  expect(screen.getByText("£604.60 for 2 payments")).toBeDefined();
  expect(screen.getByText("Refused")).toBeDefined();
  const date = screen.getByLabelText(/Date the business paid you back/);
  const save = screen.getByRole("button", { name: "Mark as paid back" });
  fireEvent.change(date, { target: { value: "" } });
  await user.click(save);
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.change(date, { target: { value: "2026-12-21" } });
  await user.click(save);
  expect(onSave).toHaveBeenCalledWith("2026-12-21");
});

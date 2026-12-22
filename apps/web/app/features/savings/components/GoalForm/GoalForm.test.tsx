import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { clearDate, pickDate } from "~/testUtils/pickDate";
import { GoalForm } from "./GoalForm";

const blank = { accountId: "", label: null, targetAmount: null, targetDate: null };
const easySaver = { id: "a1", name: "Easy saver" };
const accounts = [easySaver, { id: "a2", name: "Holiday pot" }];

describe("GoalForm", () => {
  it("opens empty, with no suggested amount or date", () => {
    render(
      <GoalForm
        initial={blank}
        mode="create"
        onCancel={vi.fn()}
        onSave={vi.fn()}
        pending={false}
      />,
    );
    expect(screen.getByLabelText<HTMLInputElement>("What are you saving for?").value).toBe("");
    expect(screen.getByLabelText<HTMLInputElement>("Amount").value).toBe("");
    expect(screen.getByLabelText("By when (optional)").textContent).toBe("Select date");
  });

  it("saves what the goal is for, its amount, date and account", async () => {
    const onSave = vi.fn();
    render(
      <GoalForm
        accounts={accounts}
        initial={blank}
        mode="create"
        onCancel={vi.fn()}
        onSave={onSave}
        pending={false}
      />,
    );
    await userEvent.type(screen.getByLabelText("What are you saving for?"), "  Holiday in Japan ");
    await userEvent.type(screen.getByLabelText("Amount"), "3000");
    pickDate(screen.getByLabelText("By when (optional)"), "2027-06-01");
    await userEvent.selectOptions(screen.getByLabelText("Saving in"), "a2");
    await userEvent.click(screen.getByRole("button", { name: "Save goal" }));
    expect(onSave).toHaveBeenCalledWith({
      accountId: "a2",
      label: "Holiday in Japan",
      targetAmount: 3000,
      targetDate: "2027-06-01",
    });
  });

  it("asks for what it is for or an amount before saving", async () => {
    const onSave = vi.fn();
    render(
      <GoalForm initial={blank} mode="create" onCancel={vi.fn()} onSave={onSave} pending={false} />,
    );
    await userEvent.type(screen.getByLabelText("What are you saving for?"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Save goal" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Enter what you are saving for or an amount.")).toBeTruthy();
    // The message sits on its field, which is marked invalid and takes focus.
    const labelInput = screen.getByLabelText("What are you saving for?");
    expect(labelInput.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(labelInput);
    // An amount alone is enough.
    await userEvent.type(screen.getByLabelText("Amount"), "50");
    await userEvent.click(screen.getByRole("button", { name: "Save goal" }));
    expect(onSave).toHaveBeenCalledWith({
      accountId: "",
      label: null,
      targetAmount: 50,
      targetDate: null,
    });
  });

  it("asks which account only when there is a choice, and requires one", async () => {
    const onSave = vi.fn();
    const { rerender } = render(
      <GoalForm
        accounts={accounts}
        initial={blank}
        mode="create"
        onCancel={vi.fn()}
        onSave={onSave}
        pending={false}
      />,
    );
    await userEvent.type(screen.getByLabelText("Amount"), "50");
    await userEvent.click(screen.getByRole("button", { name: "Save goal" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Choose the account you are saving in.")).toBeTruthy();

    rerender(
      <GoalForm
        accounts={[easySaver]}
        initial={{ ...blank, accountId: "a1" }}
        mode="create"
        onCancel={vi.fn()}
        onSave={onSave}
        pending={false}
      />,
    );
    expect(screen.queryByLabelText("Saving in")).toBeNull();
  });

  it("starts a change from the saved goal and can clear a field", async () => {
    const onSave = vi.fn();
    render(
      <GoalForm
        initial={{ accountId: "a1", label: "Bike", targetAmount: 800, targetDate: "2027-01-01" }}
        mode="change"
        onCancel={vi.fn()}
        onSave={onSave}
        pending={false}
      />,
    );
    clearDate(screen.getByLabelText("By when (optional)"));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith({
      accountId: "a1",
      label: "Bike",
      targetAmount: 800,
      targetDate: null,
    });
  });

  it("shows Saving… and blocks a second save while one is running", () => {
    render(<GoalForm initial={blank} mode="create" onCancel={vi.fn()} onSave={vi.fn()} pending />);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Saving…" }).disabled).toBe(true);
  });
});

import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChange";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { PlanNameDialog } from "./PlanNameDialog";

const setup = (over: { name?: string; saving?: boolean } = {}) => {
  const props = { onName: vi.fn(), onSave: vi.fn(), onCancel: vi.fn() };
  render(<PlanNameDialog name="" saving={false} title="Save plan" {...props} {...over} />);
  return { ...props, user: userEvent.setup() };
};
const box = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Plan name" });
const save = () => screen.getByRole("button", { name: /Save plan/ });

describe("<PlanNameDialog />", () => {
  it("asks for a name before it saves, and saves it without spaces around it", async () => {
    const { user, onSave, onName } = setup();
    await user.click(save());
    expect(screen.getByText(PLAN_FORM_PROBLEM.name)).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    await user.type(box(), " Van ");
    expect(onName).toHaveBeenLastCalledWith(" Van ");
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith("Van");
  });

  it("starts on the name, not on the close button", async () => {
    setup();
    await waitFor(() => expect(document.activeElement).toBe(box()));
  });

  it("holds a name to 60 letters, as the contract does", async () => {
    const { user } = setup();
    await user.type(box(), "a".repeat(61));
    expect(box().value).toHaveLength(60);
  });

  it("waits for the answer: no second save, and Escape keeps it open", async () => {
    const { user, onSave, onCancel } = setup({ name: "Van", saving: true });
    await user.keyboard("{Enter}{Escape}");
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { LEAVE_STEPS_COPY, LeaveBudgetStepsDialog } from "./LeaveBudgetStepsDialog";

const setup = (over: Partial<Parameters<typeof LeaveBudgetStepsDialog>[0]> = {}) => {
  const props = {
    open: true,
    saving: false,
    failed: false,
    onStay: vi.fn(),
    onDiscard: vi.fn(),
    onSave: vi.fn(),
    ...over,
  };
  render(<LeaveBudgetStepsDialog {...props} />);
  return props;
};

describe("LeaveBudgetStepsDialog", () => {
  it("offers the three choices, each calling only its own handler", () => {
    const props = setup();
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.save }));
    expect(props.onSave).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.discard }));
    expect(props.onDiscard).toHaveBeenCalledTimes(1);
    expect(props.onStay).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("leave-steps-stay"));
    expect(props.onStay).toHaveBeenCalledTimes(1);
    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it("treats Escape as Stay", () => {
    const props = setup();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(props.onStay).toHaveBeenCalledTimes(1);
    expect(props.onDiscard).not.toHaveBeenCalled();
  });

  it("holds every choice while saving", () => {
    const props = setup({ saving: true });
    expect(screen.getByTestId("leave-steps-save").textContent).toBe(LEAVE_STEPS_COPY.saving);
    fireEvent.click(screen.getByTestId("leave-steps-discard"));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(props.onDiscard).not.toHaveBeenCalled();
    expect(props.onStay).not.toHaveBeenCalled();
  });

  it("says a failed save and stays open", () => {
    setup({ failed: true });
    expect(screen.getByRole("dialog").textContent).toContain(LEAVE_STEPS_COPY.failed);
  });

  it("says nothing about a failure before one happens", () => {
    setup();
    expect(screen.getByRole("dialog").textContent).not.toContain(LEAVE_STEPS_COPY.failed);
  });
});

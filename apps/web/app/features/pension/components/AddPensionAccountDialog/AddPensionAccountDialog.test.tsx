import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const mockSubmit = vi.hoisted(() => vi.fn());
/** What the route action answered; set it and render again to deliver the answer. */
const answer = vi.hoisted(() => ({ data: undefined as unknown }));

vi.mock("react-router", () => ({
  useFetcher: () => ({ submit: mockSubmit, state: "idle", data: answer.data }),
}));

import { AddPensionAccountDialog } from "./AddPensionAccountDialog";

const DIRECT = "Extra paid in each month (optional)";

describe("AddPensionAccountDialog", () => {
  beforeEach(() => {
    mockSubmit.mockClear();
    answer.data = undefined;
  });

  it("renders the form fields when open and no default trigger", () => {
    render(<AddPensionAccountDialog isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByRole("dialog", { name: "Add a pension pot" })).toBeDefined();
    expect(screen.getByLabelText(/Pot or provider name/)).toBeDefined();
    expect(screen.getByLabelText("Current value")).toBeDefined();
    expect(screen.getByLabelText("Assumed growth a year (optional)")).toBeDefined();
    expect(screen.getByLabelText(DIRECT)).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Add pension pot$/i })).toBeNull();
  });

  it("renders a supplied trigger button and nothing when none is given", () => {
    const { rerender } = render(<AddPensionAccountDialog isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(
      <AddPensionAccountDialog
        isOpen={false}
        triggerButton={<button type="button">Open it</button>}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Open it" })).toBeDefined();
  });

  it("disables the regular payment when Past pot is selected", () => {
    render(<AddPensionAccountDialog isOpen={true} onClose={vi.fn()} />);
    const direct = screen.getByLabelText(DIRECT) as HTMLInputElement;
    expect(direct.disabled).toBe(false);
    fireEvent.click(screen.getByRole("radio", { name: /Past pot/i }));
    expect(direct.disabled).toBe(true);
    expect(direct.value).toBe("");
  });

  it("keeps Add pot on and asks for a missing name (RC-12), then submits the create intent and closes once it is saved", () => {
    const onClose = vi.fn();
    const dialog = () => <AddPensionAccountDialog isOpen={true} onClose={onClose} />;
    const { rerender } = render(dialog());
    const add = screen.getByRole("button", { name: "Add pot" });
    fireEvent.click(add);
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Enter a name for the pot.")).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText(/Pot or provider name/));
    fireEvent.change(screen.getByLabelText(/Pot or provider name/), { target: { value: "Nest" } });
    expect(screen.queryByText("Enter a name for the pot.")).toBeNull();
    fireEvent.click(add);
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "createPensionAccount",
        name: "Nest",
        balance: "0",
        // Blank growth rate: saved as unset, never a pre-filled 5%.
        interestRate: "",
        isCurrent: "true",
      }),
      { method: "POST", action: "/app/pension" },
    );
    // Open until the action answers, so a refused save keeps what was typed.
    expect(onClose).not.toHaveBeenCalled();
    answer.data = { success: true };
    rerender(dialog());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("says when the money in the pot is new", () => {
    render(<AddPensionAccountDialog isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Pot or provider name/), { target: { value: "Nest" } });
    fireEvent.click(
      screen.getByRole("switch", { name: "I already had this money before this month" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add pot" }));
    expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({ name: "Nest", heldBefore: "false" });
  });
});

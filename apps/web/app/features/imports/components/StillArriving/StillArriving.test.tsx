import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { StillArriving } from "./StillArriving";

describe("StillArriving", () => {
  it("says why it cannot be saved yet, and looks again when asked", async () => {
    const onCheck = vi.fn();
    const { rerender } = render(<StillArriving checking={false} onCheck={onCheck} />);
    expect(screen.getByText(/cannot be saved yet/)).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(onCheck).toHaveBeenCalledTimes(1);
    rerender(<StillArriving checking onCheck={onCheck} />);
    // It keeps the focus while it looks, and a second press does nothing.
    await userEvent.click(screen.getByRole("button", { name: "Checking…" }));
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(document.activeElement?.id).toBe("import-check-again");
  });
});

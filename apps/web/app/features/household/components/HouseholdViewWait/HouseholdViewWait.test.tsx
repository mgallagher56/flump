import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { HouseholdViewWait } from "./HouseholdViewWait";

describe("<HouseholdViewWait />", () => {
  it("holds the view's place while it opens, with nothing to press", () => {
    const { container } = render(<HouseholdViewWait failed={false} onRetry={vi.fn()} />);
    expect(container.querySelector("#household-view-loading")).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says the view could not open, and tries again when asked", () => {
    const onRetry = vi.fn();
    render(<HouseholdViewWait failed onRetry={onRetry} />);
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not open the household view. Check your connection and try again.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME } from "../../business.fixtures";
import { BusinessOwed } from "./BusinessOwed";

describe("BusinessOwed", () => {
  it("adds up what is owed, and asks to mark it as paid back", async () => {
    const onRepay = vi.fn();
    render(<BusinessOwed currency="GBP" payments={ACME.payments} onRepay={onRepay} />);
    const owed = screen.getByRole("list", { name: "Owed back to you" });
    expect(owed.textContent).toContain("2 payments you made");
    expect(owed.textContent).toContain("£604.60");
    await userEvent.setup().click(screen.getByRole("button", { name: "Mark as paid back" }));
    expect(onRepay).toHaveBeenCalledTimes(1);
  });

  it("is not there when nothing is owed", () => {
    const { container } = render(
      <BusinessOwed currency="GBP" payments={ACME.payments.slice(2)} onRepay={vi.fn()} />,
    );
    expect(container.textContent).toBe("");
  });
});

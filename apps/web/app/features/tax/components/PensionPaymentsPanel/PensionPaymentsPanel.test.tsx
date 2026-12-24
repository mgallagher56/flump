import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { PensionPaymentsPanel } from "./PensionPaymentsPanel";
import { pensionYear } from "./PensionPaymentsPanel.fixtures";

describe("PensionPaymentsPanel", () => {
  it("shows what was paid, the top-up, the two together and the extra relief", () => {
    // 8,000 / 0.8 = 10,000. The £1,000 trading allowance leaves £60,000 of profit, so 10,000 of it
    // moves from 40% to 20% only where it is above 50,270: 9,730 x 20% = 1,946.
    render(<PensionPaymentsPanel payments={pensionYear(61_000, 8000)} onAdd={vi.fn()} />);
    const panel = screen.getByRole("region", { name: "Pension payments" });
    expect(panel.textContent).toContain("You paid£8,000");
    expect(panel.textContent).toContain("Basic rate top-up£2,000");
    expect(panel.textContent).toContain("With the top-up£10,000");
    expect(panel.textContent).toContain("Extra tax relief in this estimate£1,946");
  });

  it("leaves the relief out with no estimate", () => {
    const payments = { ...pensionYear(61_000, 8000), note: null };
    render(<PensionPaymentsPanel payments={payments} onAdd={vi.fn()} />);
    expect(screen.queryByText("Extra tax relief in this estimate")).toBeNull();
  });

  it("adds another payment", async () => {
    const onAdd = vi.fn();
    render(<PensionPaymentsPanel payments={pensionYear(61_000, 8000)} onAdd={onAdd} />);
    await userEvent.click(screen.getByRole("button", { name: "Add a pension payment" }));
    expect(onAdd).toHaveBeenCalledOnce();
  });
});

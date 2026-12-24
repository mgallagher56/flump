import { formatCurrency } from "@flump/format";
import { Plus } from "@flump/icons/web";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME } from "../../business.fixtures";
import { BusinessPayments } from "./BusinessPayments";

const draw = (payments: ComponentProps<typeof BusinessPayments>["payments"]) => {
  const [onOpen, onRepay] = [vi.fn(), vi.fn()];
  render(
    <BusinessPayments
      addPayment={{ id: "add", label: "Add a payment", icon: Plus, onSelect: vi.fn() }}
      currency="GBP"
      money={(amount, currency = "GBP") => formatCurrency(amount, currency, { fractionDigits: 2 })}
      payments={payments}
      today="2026-12-24"
      onOpen={onOpen}
      onRepay={onRepay}
    />,
  );
  return { user: userEvent.setup(), onOpen, onRepay };
};

describe("<BusinessPayments />", () => {
  it("adds up what is owed and what was paid, and says what each payment was", async () => {
    const { user, onOpen, onRepay } = draw(ACME.payments);
    const owed = screen.getByRole("list", { name: "Owed back to you" });
    expect(owed.textContent).toContain("2 payments you made");
    expect(owed.textContent).toContain("£604.60");
    expect(screen.getByText("£758.00 paid so far, in 4 payments.")).toBeDefined();
    const rows = within(screen.getByRole("list", { name: "Payments" })).getAllByRole("listitem");
    const [hosting, laptop, insurance, formation] = rows.map((row) => row.textContent);
    expect(hosting).toContain("Paid 3 Dec 2026 to Railway, with a receipt");
    expect(hosting).toContain("owed back to you");
    expect(laptop).toContain("60% of £1,000.00");
    expect(laptop).toContain("£600.00");
    expect(insurance).not.toContain("back");
    expect(formation).toContain("paid back 1 Nov 2026");
    await user.click(screen.getByRole("button", { name: "Laptop" }));
    expect(onOpen).toHaveBeenCalledWith(ACME.payments[1]);
    await user.click(screen.getByRole("button", { name: "Mark as paid back" }));
    expect(onRepay).toHaveBeenCalledTimes(1);
  });

  it("charts the business's part of what was paid each month", async () => {
    draw(ACME.payments);
    // October 50.00, November 103.40, December 4.60 + 60% of 1,000.00 = 604.60: 758.00 in all.
    const chart = await screen.findByRole("figure", { name: "Paid each month" });
    expect(chart.textContent).toContain(
      "£758.00 paid from October 2026 to December 2026. The largest month was December 2026, at £604.60.",
    );
  });

  it("shows nothing owed when the business paid for everything", () => {
    draw(ACME.payments.slice(2));
    expect(screen.queryByText("Owed back to you")).toBeNull();
  });

  it("says how to start", () => {
    draw([]);
    expect(screen.getByRole("heading", { name: "No payments yet" })).toBeDefined();
  });
});

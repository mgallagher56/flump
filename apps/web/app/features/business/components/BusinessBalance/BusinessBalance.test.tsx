import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessBalance } from "./BusinessBalance";
import type { BusinessBalanceProps } from "./BusinessBalance";

const show = (over: Partial<BusinessBalanceProps> = {}) => {
  const onType = vi.fn<() => void>();
  render(
    <BusinessBalance
      costs={ACME.costs}
      currency="GBP"
      money={(amount) => `£${amount.toFixed(2)}`}
      moneyIn={ACME.moneyIn}
      payments={ACME.payments}
      saved={ACME.business.balance}
      today={TODAY}
      onType={onType}
      {...over}
    />,
  );
  return onType;
};

describe("BusinessBalance", () => {
  it("asks for a balance when there is none, and shows no figure", async () => {
    const onType = show({ saved: null });
    expect(screen.queryByRole("list")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Add bank balance" }));
    expect(onType).toHaveBeenCalledTimes(1);
  });

  it("leaves out the months when there are no regular costs to cover", () => {
    show({ costs: [] });
    expect(screen.getByRole("list").textContent).toContain("£1,700.20");
    expect(screen.queryByText("Regular costs it covers")).toBeNull();
  });

  it("covers no months when nothing is left", () => {
    show({ saved: { amount: -5000, date: "2026-12-01" } });
    expect(screen.getByText("0 months")).toBeDefined();
  });
});

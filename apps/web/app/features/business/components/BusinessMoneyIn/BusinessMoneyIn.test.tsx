import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessMoneyIn } from "./BusinessMoneyIn";
import type { BusinessMoneyInProps } from "./BusinessMoneyIn";

const show = (over: Partial<BusinessMoneyInProps> = {}) => {
  const onOpen = vi.fn<BusinessMoneyInProps["onOpen"]>();
  render(
    <BusinessMoneyIn
      addMoneyIn={{ id: "a", label: "Add money in" }}
      currency="GBP"
      money={(amount) => `£${amount.toFixed(2)}`}
      moneyIn={ACME.moneyIn}
      payments={ACME.payments}
      today={TODAY}
      onOpen={onOpen}
      {...over}
    />,
  );
  return onOpen;
};
const rowsOf = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

describe("BusinessMoneyIn", () => {
  it("lists what came in, and opens one", async () => {
    const onOpen = show();
    expect(rowsOf("All money in")).toEqual([
      expect.stringMatching(/^Start-up money11 Dec 2026, put in by an owner or director.*£500\.00/),
      expect.stringMatching(/^App sales10 Dec 2026, sales.*£200\.20/),
    ]);
    await userEvent.setup().click(screen.getByRole("button", { name: "App sales" }));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(ACME.moneyIn[1]);
  });

  it("sets each month's money in beside what was paid, without the owner's own money", () => {
    show();
    // December: 200.20 in, 4.60 + 600.00 out, so 404.40 more out. November is the insurance.
    expect(rowsOf("Month by month")).toEqual([
      expect.stringMatching(
        /^December 2026£200\.20 in and £604\.60 out, with £500\.00 put in by its owners or directors.*£404\.40.*more out than in$/,
      ),
      expect.stringMatching(
        /^November 2026£0\.00 in and £103\.40 out.*£103\.40.*more out than in$/,
      ),
      expect.stringMatching(/^October 2026/),
    ]);
  });

  it("says so when there is nothing, and draws no months", () => {
    show({ moneyIn: [], payments: [] });
    expect(screen.getByText("No money in yet")).toBeDefined();
    expect(screen.queryByText("Month by month")).toBeNull();
  });
});

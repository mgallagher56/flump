import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME, ACME_SHARED, PRIYA } from "../../business.fixtures";
import { BusinessOwed } from "./BusinessOwed";
import type { BusinessOwedProps } from "./BusinessOwed";

const show = (over: Partial<BusinessOwedProps> = {}) => {
  cleanup();
  const onRepay = vi.fn<BusinessOwedProps["onRepay"]>();
  const { container } = render(
    <BusinessOwed
      currency="GBP"
      nameOf={(id) => (id === PRIYA ? "Priya" : null)}
      payments={ACME.payments}
      shared={false}
      onRepay={onRepay}
      {...over}
    />,
  );
  return { container, onRepay, user: userEvent.setup() };
};
const press = (name: string) => screen.getByRole("button", { name });

describe("BusinessOwed", () => {
  it("adds up what is owed, and asks to mark it as paid back", async () => {
    const { onRepay, user } = show();
    const owed = screen.getByRole("list", { name: "Owed back to you" });
    expect(owed.textContent).toContain("2 payments you made");
    expect(owed.textContent).toContain("£604.60");
    await user.click(press("Mark as paid back"));
    expect(onRepay).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("keeps what each person is owed apart", async () => {
    const { onRepay, user } = show({ payments: ACME_SHARED.payments, shared: true });
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringMatching(/^1 payment you made.*£4\.60/),
      expect.stringMatching(/^1 payment Priya made.*£600\.00/),
    ]);
    await user.click(press("Mark as paid back to Priya"));
    expect(onRepay).toHaveBeenLastCalledWith(PRIYA);
    await user.click(press("Mark as paid back to you"));
    expect(onRepay).toHaveBeenLastCalledWith(null);
  });

  it("is not there when nothing is owed", () => {
    expect(show({ payments: ACME.payments.slice(2) }).container.textContent).toBe("");
  });
});

import type { DebtItem } from "@flump/finance-engine";
import { fireEvent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { DebtAccountsList } from "./DebtAccountsList";

// The shared setup's Link renders its children only; here it is an anchor, so its target shows.
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    Link: ({ to, children, ...rest }: { to: string; children?: ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

const debt = (over: Partial<DebtItem> & { id: string }): DebtItem => ({
  name: "Card",
  balance: 1000,
  apr: 20,
  minimumPayment: 25,
  type: "credit_card",
  ...over,
});

describe("DebtAccountsList", () => {
  it("links each debt to its paid-off-by month on the account page, or offers one", () => {
    customRender(
      <DebtAccountsList
        debts={[debt({ id: "a", name: "Card" }), debt({ id: "b", name: "Loan", type: "loan" })]}
        payoffMonths={{ b: "2028-03-01" }}
      />,
    );
    const offer = screen.getByRole("link", { name: "Set a paid-off-by month for Card" });
    expect(offer.getAttribute("href")).toBe("/app/accounts/a#payoff-goal");
    expect(offer.textContent).toBe("Set a paid-off-by month");
    const set = screen.getByRole("link", { name: "Loan: Paid off by March 2028" });
    expect(set.getAttribute("href")).toBe("/app/accounts/b#payoff-goal");
    expect(set.textContent).toBe("Paid off by March 2028");
  });

  it("titles the list 'Your debts' and marks each row as a list row", () => {
    const { container } = customRender(
      <DebtAccountsList debts={[debt({ id: "a" }), debt({ id: "b" })]} />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Your debts" })).toBeDefined();
    expect(container.querySelectorAll("[data-list-row]")).toHaveLength(2);
    expect(container.textContent).not.toMatch(/liability|creditor/i);
  });

  it("shows one figure per row, the balance, with the type label as the detail", () => {
    customRender(
      <DebtAccountsList
        debts={[debt({ id: "a", balance: 3000, apr: 22.9, minimumPayment: 90 })]}
      />,
    );
    const row = within(screen.getByRole("listitem"));
    expect(row.getByText("£3,000")).toBeDefined();
    expect(row.getByText("Credit card")).toBeDefined();
    expect(row.queryByText(/APR/)).toBeNull();
    expect(row.queryByText(/£90/)).toBeNull();
    expect(screen.getByText(/see or change its rate and minimum payment/)).toBeDefined();
  });

  it("shows a balance stored as a negative amount (#665) as a positive amount owed", () => {
    customRender(<DebtAccountsList debts={[debt({ id: "a", balance: -4500 })]} />);
    const row = within(screen.getByRole("listitem"));
    expect(row.getByText("£4,500")).toBeDefined();
    expect(row.queryByText(/[-−]£/)).toBeNull();
  });

  it("says 'Rate not added' only where the APR is unknown, with no extra button", () => {
    customRender(
      <DebtAccountsList
        debts={[
          debt({ id: "a", name: "Mystery card", apr: 0, aprKnown: false }),
          debt({ id: "b", name: "Zero card", apr: 0, aprKnown: true }),
        ]}
      />,
    );
    expect(screen.queryByText("Not set")).toBeNull();
    expect(screen.getByText(/Rate not added/)).toBeDefined();
    expect(screen.queryByRole("button", { name: /Add the rate/ })).toBeNull();
    expect(screen.queryByText(/APR/)).toBeNull();
  });

  it("opens the debt's page from the row, which has no button of its own", () => {
    customRender(<DebtAccountsList debts={[debt({ id: "a" })]} />);
    expect(screen.getByRole("link", { name: "Card" }).getAttribute("href")).toBe("/app/accounts/a");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps rows past the eighth behind Show all", () => {
    const many = Array.from({ length: 10 }, (_, i) => debt({ id: `d${i}`, name: `Debt ${i}` }));
    customRender(<DebtAccountsList debts={many} />);
    const list = within(screen.getByRole("list", { name: "Your debts" }));
    expect(list.getAllByRole("listitem")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show all 10 debts" }));
    expect(list.getAllByRole("listitem")).toHaveLength(10);
  });

  it("states an empty list plainly", () => {
    customRender(<DebtAccountsList debts={[]} />);
    expect(screen.getByText("No debts added")).toBeDefined();
  });
});

describe("DebtAccountsList: overdrawn current accounts", () => {
  const overdrawn = [
    { id: "cur", name: "Everyday", overdrawn: 120.5, limit: 500 },
    { id: "joint", name: "Joint bills", overdrawn: 40, limit: null },
  ];

  it("lists each after the debts, with the amount below zero and any limit", () => {
    customRender(
      <DebtAccountsList debts={[debt({ id: "a", name: "Card" })]} overdrawnAccounts={overdrawn} />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    const first = within(rows[1]);
    // To the pound, as the debt rows: 120.50 below zero rounds half up to £121; the limit is £500.
    expect(first.getByText("£121")).toBeDefined();
    expect(first.getByText(/Overdraft limit £500/)).toBeDefined();
    expect(first.getByRole("link", { name: "Everyday" }).getAttribute("href")).toBe(
      "/app/accounts/cur",
    );
    // An overdraft is not in the payoff plan, so it takes no paid-off-by month.
    expect(first.getAllByRole("link")).toHaveLength(1);
    expect(within(rows[2]).queryByText(/Overdraft limit/)).toBeNull();
  });

  it("with no debts, lists only the overdrawn accounts and never says no debts added", () => {
    customRender(<DebtAccountsList debts={[]} overdrawnAccounts={overdrawn} />);
    expect(screen.queryByText("No debts added")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("counts the overdrawn rows inside the cap of eight", () => {
    const debts = Array.from({ length: 7 }, (_, i) => debt({ id: `d${i}`, name: `Debt ${i}` }));
    customRender(<DebtAccountsList debts={debts} overdrawnAccounts={overdrawn} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show all 9 debts" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
  });
});

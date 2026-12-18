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

const baseProps = { onDeleteDebt: vi.fn(), onUpdateDebt: vi.fn() };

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
        {...baseProps}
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
      <DebtAccountsList {...baseProps} debts={[debt({ id: "a" }), debt({ id: "b" })]} />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Your debts" })).toBeDefined();
    expect(container.querySelectorAll("[data-list-row]")).toHaveLength(2);
    expect(container.textContent).not.toMatch(/liability|creditor/i);
  });

  it("shows one figure per row, the balance, with the type label as the detail", () => {
    customRender(
      <DebtAccountsList
        {...baseProps}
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
    customRender(<DebtAccountsList {...baseProps} debts={[debt({ id: "a", balance: -4500 })]} />);
    const row = within(screen.getByRole("listitem"));
    expect(row.getByText("£4,500")).toBeDefined();
    expect(row.queryByText(/[-−]£/)).toBeNull();
  });

  it("says 'Rate not added' only where the APR is unknown, with no extra button", () => {
    customRender(
      <DebtAccountsList
        {...baseProps}
        debts={[
          debt({ id: "a", name: "Mystery card", apr: 0, aprKnown: false }),
          debt({ id: "b", name: "Zero card", apr: 0, aprKnown: true }),
        ]}
      />,
    );
    expect(screen.queryByText("Not set")).toBeNull();
    expect(screen.getByText("Rate not added")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Add the rate/ })).toBeNull();
    expect(screen.queryByText(/APR/)).toBeNull();
  });

  it("opens the edit dialog from Edit for a debt with no rate", () => {
    customRender(
      <DebtAccountsList {...baseProps} debts={[debt({ id: "a", apr: 0, aprKnown: false })]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Card" }));
    expect(screen.getByRole("dialog", { name: "Edit debt" })).toBeDefined();
  });

  it("opens the edit dialog when the page sets editingId", () => {
    const onEditingIdChange = vi.fn();
    customRender(
      <DebtAccountsList
        {...baseProps}
        debts={[debt({ id: "a" })]}
        editingId="a"
        onEditingIdChange={onEditingIdChange}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Edit debt" })).toBeDefined();
  });

  it("lets a user clear the APR via an Edit dialog, sending only the changed fields", () => {
    const onUpdateDebt = vi.fn();
    customRender(
      <DebtAccountsList
        {...baseProps}
        debts={[debt({ id: "a", apr: 21.9, aprKnown: true })]}
        onUpdateDebt={onUpdateDebt}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Card" }));
    fireEvent.change(screen.getByLabelText(/^Interest rate/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onUpdateDebt).toHaveBeenCalledWith("a", { apr: 0, aprKnown: false });
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });

  it("has one edit control per row and no inline delete", () => {
    customRender(
      <DebtAccountsList {...baseProps} debts={[debt({ id: "a" }), debt({ id: "b" })]} />,
    );
    const rows = screen.getAllByRole("listitem");
    for (const row of rows) {
      expect(within(row).getAllByRole("button")).toHaveLength(1);
    }
    expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
  });

  it("deletes from the edit dialog: closes it and hands the id to the page", () => {
    const onDeleteDebt = vi.fn();
    customRender(
      <DebtAccountsList {...baseProps} debts={[debt({ id: "a" })]} onDeleteDebt={onDeleteDebt} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Card" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete debt" }));
    expect(onDeleteDebt).toHaveBeenCalledWith("a");
    expect(screen.queryByRole("dialog", { name: "Edit debt" })).toBeNull();
  });

  it("keeps rows past the eighth behind a drawer", () => {
    const many = Array.from({ length: 10 }, (_, i) => debt({ id: `d${i}`, name: `Debt ${i}` }));
    customRender(<DebtAccountsList {...baseProps} debts={many} />);
    expect(
      within(screen.getByRole("list", { name: "Your debts" })).getAllByRole("listitem"),
    ).toHaveLength(8);
    expect(screen.getByText("More debts")).toBeDefined();
  });

  it("states an empty list plainly", () => {
    customRender(<DebtAccountsList {...baseProps} debts={[]} />);
    expect(screen.getByText("No debts added")).toBeDefined();
  });
});

describe("DebtAccountsList: overdrawn current accounts", () => {
  const overdrawn = [
    { id: "cur", name: "Everyday", overdrawn: 120.5, limit: 500 },
    { id: "joint", name: "Joint bills", overdrawn: 40, limit: null },
  ];

  it("lists each after the debts, read-only, with the amount below zero and any limit", () => {
    const onDeleteDebt = vi.fn();
    const onUpdateDebt = vi.fn();
    const { container } = customRender(
      <DebtAccountsList
        debts={[debt({ id: "a", name: "Card" })]}
        overdrawnAccounts={overdrawn}
        onDeleteDebt={onDeleteDebt}
        onUpdateDebt={onUpdateDebt}
      />,
    );
    const list = within(screen.getByRole("list", { name: "Overdrawn current accounts" }));
    const rows = list.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    const first = within(rows[0]);
    // To the pound, as the debt rows: 120.50 below zero rounds half up to £121; the limit is £500.
    expect(first.getByText("£121")).toBeDefined();
    expect(first.getByText("Overdraft limit £500")).toBeDefined();
    expect(first.getByRole("link", { name: "View Everyday" }).getAttribute("href")).toBe(
      "/app/accounts/cur",
    );
    // No edit or delete control on a derived row.
    expect(first.queryByRole("button")).toBeNull();
    expect(within(rows[1]).queryByText(/Overdraft limit/)).toBeNull();
    // Three rows in all: the card and the two current accounts.
    expect(container.querySelectorAll("[data-list-row]")).toHaveLength(3);
    expect(onDeleteDebt).not.toHaveBeenCalled();
    expect(onUpdateDebt).not.toHaveBeenCalled();
  });

  it("with no debts, lists only the overdrawn accounts and never says no debts added", () => {
    customRender(<DebtAccountsList {...baseProps} debts={[]} overdrawnAccounts={overdrawn} />);
    expect(screen.queryByText("No debts added")).toBeNull();
    expect(screen.queryByRole("list", { name: "Your debts" })).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("counts the overdrawn rows inside the cap of eight, the rest behind the drawer", () => {
    const debts = Array.from({ length: 6 }, (_, i) => debt({ id: `d${i}`, name: `Debt ${i}` }));
    const accounts = Array.from({ length: 4 }, (_, i) => ({
      id: `c${i}`,
      name: `Current ${i}`,
      overdrawn: 10 + i,
      limit: null,
    }));
    const { container } = customRender(
      <DebtAccountsList {...baseProps} debts={debts} overdrawnAccounts={accounts} />,
    );
    // Six debts and two current accounts show; the last two wait in the drawer.
    expect(container.querySelectorAll("[data-list-row]")).toHaveLength(8);
    expect(
      within(screen.getByRole("list", { name: "Overdrawn current accounts" })).getAllByRole(
        "listitem",
      ),
    ).toHaveLength(2);
    const trigger = screen.getByRole("button", { name: /More debts/ });
    expect(trigger.textContent).toMatch(/2 more debts/);
    fireEvent.click(trigger);
    expect(
      within(screen.getByRole("list", { name: "More overdrawn current accounts" })).getAllByRole(
        "listitem",
      ),
    ).toHaveLength(2);
    expect(container.querySelectorAll("[data-list-row]")).toHaveLength(10);
  });
});

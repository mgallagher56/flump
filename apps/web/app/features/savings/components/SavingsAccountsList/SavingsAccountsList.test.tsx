import { fireEvent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import type { Account } from "~/containers/accounts/types";
import customRender from "~/testUtils/customRender";
import { SavingsAccountsList } from "./SavingsAccountsList";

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

describe("<SavingsAccountsList />", () => {
  const mockAccounts: Array<Account> = [
    {
      id: "acc-1",
      name: "High Yield Saver",
      type: "Savings",
      balance: 10_000.4,
      interestRate: 4.75,
      monthlyContribution: 250,
      created_at: "2026-01-01",
      user_id: "u1",
    },
  ];

  test("shows one figure per row: the balance in whole pounds", () => {
    const { container } = customRender(<SavingsAccountsList accounts={mockAccounts} />);
    expect(screen.getByText("Your accounts")).toBeDefined();
    const row = container.querySelector("[data-list-row]") as HTMLElement;
    expect(row.textContent).toContain("High Yield Saver");
    // P65: every row shows its one figure, a single account too: £10,000.40 to the pound is £10,000.
    expect(row.textContent).toContain("£10,000");
    expect(row.textContent).not.toContain("4.75%");
    expect(row.textContent).not.toContain("£250");
    expect(screen.getByRole("link", { name: "High Yield Saver" }).getAttribute("href")).toBe(
      "/app/accounts/acc-1",
    );
  });

  test("has no ISA bar: the allowance is the KPI above, shown once", () => {
    customRender(<SavingsAccountsList accounts={mockAccounts} />);
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  test("has no number inputs (money is edited in the account form)", () => {
    const { container } = customRender(<SavingsAccountsList accounts={mockAccounts} />);
    expect(container.querySelector('input[type="number"]')).toBeNull();
  });

  test("the row opens the account and carries no button of its own", () => {
    customRender(<SavingsAccountsList accounts={mockAccounts} />);
    expect(within(screen.getByRole("listitem")).queryByRole("button")).toBeNull();
  });

  test("says the kind under the name, and a joint account's share", () => {
    customRender(
      <SavingsAccountsList
        accounts={[
          {
            id: "ea1",
            name: "Rainy day",
            type: "Saving",
            accountSubtype: "easy_access",
            balance: 3040,
            ownership: "joint",
            sharePercent: 40,
          },
        ]}
      />,
    );
    expect(screen.getByRole("listitem").textContent).toContain("Easy access savings · Joint, 40%");
  });

  test("keeps accounts past the eighth behind Show all", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      ...mockAccounts[0],
      id: `acc-${i}`,
      name: `Account ${i}`,
    }));
    customRender(<SavingsAccountsList accounts={many} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show all 10 accounts" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
  });

  test("lists the children's savings under their own heading, with a total for more than one", () => {
    const childs: Array<Account> = [
      { id: "c1", name: "For Sam", type: "Saving", balance: 2000.4 },
      { id: "c2", name: "For Ali", type: "Saving", balance: 3000 },
    ];
    const { rerender } = customRender(
      <SavingsAccountsList accounts={childs} childrenTotal={5000.4} />,
    );
    expect(screen.getByRole("heading", { name: "Children's savings" })).toBeDefined();
    expect(screen.getByText(/They are not in your savings total/)).toBeDefined();
    expect(screen.getByTestId("savings-children-total").textContent).toBe("£5,000");
    rerender(<SavingsAccountsList accounts={childs.slice(0, 1)} childrenTotal={2000.4} />);
    // A total that repeats its one row is noise.
    expect(screen.queryByTestId("savings-children-total")).toBeNull();
  });
});

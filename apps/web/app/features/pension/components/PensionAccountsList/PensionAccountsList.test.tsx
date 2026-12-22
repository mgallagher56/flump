import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", () => ({
  Link: ({ children, to, ...rest }: { children?: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

import type { Account } from "~/containers/accounts/types";
import { PensionAccountsList } from "./PensionAccountsList";

describe("PensionAccountsList", () => {
  it("names each saved pot with a link to its account page, not a button that navigates", () => {
    // A button styled as plain text gave no cue on a touch screen (text-controls audit).
    render(
      <PensionAccountsList
        accounts={[{ id: "pen-1", name: "Workplace pension", type: "Pension", balance: 1000 }]}
      />,
    );
    const link = screen.getByRole("link", { name: "Workplace pension" });
    expect(link.getAttribute("href")).toBe("/app/accounts/pen-1");
    expect(screen.queryByRole("button", { name: "Workplace pension" })).toBeNull();
  });

  it("renders nothing when there are no pots", () => {
    const { container } = render(<PensionAccountsList accounts={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("lists each pot with one figure per row: the balance", () => {
    const mockAccounts: Array<Account> = [
      {
        id: "p1",
        name: "Workplace pot",
        type: "Pension",
        balance: 3000,
        interestRate: 5.0,
        isCurrent: true,
      },
      {
        id: "p2",
        name: "Old employer pot",
        type: "Pension",
        balance: 27_000,
        interestRate: 6.0,
        isCurrent: false,
      },
    ];
    const { container } = render(<PensionAccountsList accounts={mockAccounts} />);
    const rows = container.querySelectorAll("[data-list-row]");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain("Workplace pot");
    expect(rows[0]?.textContent).toContain("Current pot");
    expect(rows[0]?.textContent).toContain("£3,000");
    expect(rows[1]?.textContent).toContain("Past pot");
    expect(rows[1]?.textContent).toContain("£27,000");
    // Rates and shares live on the pot's page, not the row.
    expect(container.textContent).not.toMatch(/%/);
  });

  it("leaves the balance off a single pot (the hero shows it), and the row has no button", () => {
    const { container } = render(
      <PensionAccountsList
        accounts={[{ id: "p1", name: "Workplace pension", type: "Pension", balance: 96_000 }]}
      />,
    );
    expect(container.querySelector("[data-list-row]")?.textContent).not.toContain("£96,000");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps pots after the eighth behind Show all", () => {
    const many = Array.from({ length: 10 }, (_, i): Account => ({
      id: `p${i}`,
      name: `Pot ${i}`,
      type: "Pension",
      balance: 1000 + i,
      isCurrent: true,
    }));
    const { container } = render(<PensionAccountsList accounts={many} />);
    expect(container.querySelectorAll("[data-list-row]")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show all 10 pots" }));
    expect(container.querySelectorAll("[data-list-row]")).toHaveLength(10);
  });
});

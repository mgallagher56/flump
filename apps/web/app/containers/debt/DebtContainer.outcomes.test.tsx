import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import DebtContainer from "./DebtContainer";

/**
 * What the person sees in the cases a mutation run showed DebtContainer.test.tsx does not check:
 * the overdrawn accounts and paid-off-by months in the list, and the way back up to it.
 */

const router = vi.hoisted(() => ({
  loaderData: {} as object,
  sent: [] as Array<{ fields: object; answer: (data: object) => void }>,
}));

vi.mock("react-router", async () => {
  const { useState } = await vi.importActual<typeof import("react")>("react");
  return {
    ...(await vi.importActual<typeof import("react-router")>("react-router")),
    useInRouterContext: () => false,
    useLoaderData: () => router.loaderData,
    useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
    useRouteLoaderData: () => undefined,
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
    useFetcher: () => {
      const [data, answer] = useState<object>();
      return {
        data,
        state: "idle",
        submit: (fields: object) => router.sent.push({ fields, answer }),
      };
    },
    Link: ({
      to,
      children,
      state: _state,
      ...rest
    }: {
      to: string;
      children: ReactNode;
      state?: unknown;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

const card = {
  id: "d1",
  name: "Barclaycard",
  type: "Credit Card",
  balance: -1200,
  monthlyContribution: 40,
};
const loan = {
  id: "d2",
  name: "Car loan",
  type: "Loan",
  balance: -4500,
  interestRate: 7.9,
  monthlyContribution: 150,
};

const show = (more: object = {}) => {
  router.loaderData = { accounts: [card, loan], ...more };
  return render(<DebtContainer />);
};

afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(() => {
  router.sent = [];
});

describe("DebtContainer: Your debts", () => {
  it("lists a current account below zero after the debts, with what it is overdrawn by", () => {
    show({ overdrawnAccounts: [{ id: "a1", name: "Everyday", overdrawn: 250, limit: 500 }] });
    const rows = within(screen.getByRole("list", { name: "Your debts" })).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[2]?.textContent).toContain("Everyday");
    expect(rows[2]?.textContent).toContain("£250");
  });

  it("says each debt's paid-off-by month, or offers to set one", () => {
    show({ payoffMonths: { d2: "2027-06-01" } });
    expect(
      screen.getByRole("link", { name: "Car loan: Paid off by June 2027" }).getAttribute("href"),
    ).toBe("/app/accounts/d2#payoff-goal");
    expect(screen.queryByRole("link", { name: /Barclaycard: Paid off by/ })).toBeNull();
  });

  it("Update your details brings the top of the list into view", () => {
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    show();
    fireEvent.click(screen.getByRole("button", { name: "Show estimate: pay more each month" }));
    // Only what this press scrolls: opening the tool may scroll too.
    scrolled.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Update your details" }));
    expect(scrolled.mock.contexts).toEqual([screen.getByRole("heading", { name: "Your debts" })]);
    expect(scrolled.mock.calls).toEqual([[{ block: "start" }]]);
  });
});

describe("DebtContainer: no debts", () => {
  it("says nothing of an overdrawn account the person counts no share of", () => {
    // A joint account £300 below zero at a 0% share: £0 is theirs.
    const joint = { id: "a1", name: "Joint", type: "Current", ownership: "joint", sharePercent: 0 };
    show({ accounts: [{ ...joint, balance: -300 }], overdrawnCurrentTotal: 0 });
    expect(screen.getByRole("heading", { level: 2, name: "No debts added" })).toBeDefined();
    expect(screen.queryByText(/below zero/)).toBeNull();
  });
});

import type { RawAccount } from "@flump/finance-engine";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fetchAddEditAccountsDialog } from "~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile";
import AccountDetailContainer from "./AccountDetailContainer";

/**
 * What the person sees, and what is sent, in the cases a mutation run showed
 * AccountDetailContainer.test.tsx does not check: goals saved and removed, and blank balances.
 */

interface Goal {
  id: string;
  accountId: string;
  label: string | null;
  targetAmount: number | null;
  targetDate: string | null;
  updatedAt: string;
}

const router = vi.hoisted(() => ({
  loaderData: {} as object,
  /** Every save, in order, with a way to answer it on the fetcher that sent it. */
  sent: [] as Array<{ fields: object; options: object; answer: (data: object) => void }>,
}));

vi.mock("react-router", async () => {
  const { useState } = await vi.importActual<typeof import("react")>("react");
  return {
    ...(await vi.importActual<typeof import("react-router")>("react-router")),
    useLocation: () => ({ state: null }),
    useLoaderData: () => router.loaderData,
    useRouteLoaderData: () => undefined,
    // Each fetcher keeps its own answer, as the router's do.
    useFetcher: () => {
      const [data, answer] = useState<object>();
      return {
        data,
        state: "idle",
        submit: (fields: object, options: object) => {
          router.sent.push({ fields, options, answer });
        },
      };
    },
    Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

const goal = (over: Partial<Goal>): Goal => ({
  id: "g1",
  accountId: "s1",
  label: "Boat",
  targetAmount: 2400,
  targetDate: null,
  updatedAt: "2026-06-01T09:00:00.000Z",
  ...over,
});

const saver = {
  id: "s1",
  name: "Holiday saver",
  type: "Saving",
  balance: 2000,
  monthlyContribution: 100,
};
const otherSaver = { id: "s2", name: "Rainy day", type: "Saving", balance: 3000 };
const loan = {
  id: "l1",
  name: "Car loan",
  type: "Loan",
  balance: -1200,
  interestRate: 0,
  monthlyContribution: 50,
};
const payoff = goal({
  id: "p1",
  accountId: "l1",
  label: "Clear the car",
  targetAmount: null,
  targetDate: "2026-12-01",
});

const show = (account: object, goals: Array<Goal> = [], accounts?: Array<object>) => {
  router.loaderData = { account: account as RawAccount, accountDetails: [], goals, accounts };
  return render(<AccountDetailContainer />);
};

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const POST = { method: "POST" };
const lastSent = () => router.sent.at(-1);
const answer = (data: object) => act(async () => lastSent()?.answer(data));
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const section = () => screen.getByRole("region", { name: "Paid off by" });

beforeEach(() => {
  router.sent = [];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

beforeAll(async () => {
  await fetchAddEditAccountsDialog();
});

describe("AccountDetailContainer: goals on a savings account", () => {
  it("measures a goal against this account and the person's whole savings", () => {
    show(saver, [goal({})], [saver, otherSaver]);
    const goals = screen.getByRole("list", { name: "Goals" }).textContent;
    expect(goals).toContain("£2,000 of £2,400 saved.");
    // £400 short at £100 a month: 4 months from June.
    expect(goals).toContain("Estimated time to reach it: 4 months, around October 2026.");
    // Savings of 2,000 + 3,000, less 2,400.
    expect(goals).toContain("Spent today, it would leave your savings at £2,600.");
    // 5,000 + 4 × 100, less 2,400.
    expect(goals).toContain("Spent in October 2026, your savings could be £3,000.");
    // The page is this account's own, so the goal does not name it.
    expect(screen.queryByRole("link", { name: "Holiday saver" })).toBeNull();
  });

  it("counts this account alone when the others could not be read", () => {
    show(saver, [goal({})]);
    // 2,400 against 2,000.
    expect(screen.getByRole("list", { name: "Goals" }).textContent).toContain(
      "This goal is £400 more than your savings today.",
    );
  });

  it("saves a new goal on this account and says so", async () => {
    show(saver);
    press("Add a goal");
    type("What are you saving for?", "Boat");
    type("Amount", "750");
    press("Save goal");
    expect(router.sent.map(({ fields, options }) => ({ fields, options }))).toEqual([
      {
        fields: {
          intent: "create-goal",
          accountId: "s1",
          label: "Boat",
          targetAmount: "750",
          targetDate: "",
        },
        options: POST,
      },
    ]);
    await answer({ success: true });
    expect(screen.getByText("Goal saved.")).toBeDefined();
  });

  it("keeps the form open and says why when a goal is not saved", async () => {
    show(saver);
    press("Add a goal");
    type("What are you saving for?", "Boat");
    press("Save goal");
    await answer({ success: false, error: "That is one goal too many." });
    expect(screen.getByRole("alert").textContent).toContain("That is one goal too many.");
    expect(field("What are you saving for?").value).toBe("Boat");
  });

  it("changes a goal at the version it was read", () => {
    show(saver, [goal({})]);
    press("Change Boat");
    type("Amount", "2600");
    press("Save changes");
    expect(lastSent()).toMatchObject({
      fields: {
        intent: "update-goal",
        goalId: "g1",
        version: "2026-06-01T09:00:00.000Z",
        label: "Boat",
        targetAmount: "2600",
        targetDate: "",
      },
      options: POST,
    });
  });

  it("removes the goal pressed", async () => {
    show(saver, [goal({}), goal({ id: "g2", label: "Car" })]);
    press("Remove Car");
    expect(lastSent()).toMatchObject({
      fields: { intent: "delete-goal", goalId: "g2" },
      options: POST,
    });
    await answer({ success: true });
    expect(screen.getByText("Goal removed.")).toBeDefined();
  });
});

describe("AccountDetailContainer: a debt's paid-off-by month", () => {
  it("works out the payment from this month to the month chosen, and lists the goal once", () => {
    show(loan, [payoff]);
    // £1,200 at 0% over July to December, 6 months: £200 a month, against £50 saved.
    expect(section().textContent).toContain(
      "To clear it by December 2026: about £200 a month for 6 months.",
    );
    expect(section().textContent).toContain(
      "That is £150 a month more than the £50 saved as your payment.",
    );
    expect(screen.queryByRole("region", { name: "Account goals" })).toBeNull();
    expect(section().textContent).not.toContain("Lenders often limit");
  });

  it("says lenders limit overpaying, on a mortgage only", () => {
    show({ ...loan, id: "m1", name: "Home loan", type: "Mortgage" }, [
      { ...payoff, accountId: "m1" },
    ]);
    expect(section().textContent).toContain(
      "Lenders often limit how much you can overpay each year",
    );
  });

  it("changes the month and keeps the goal's name, with no amount", async () => {
    show(loan, [payoff]);
    press("Change month");
    type("Month", "3");
    type("Year", "2027");
    press("Save month");
    expect(lastSent()).toMatchObject({
      fields: {
        intent: "update-goal",
        goalId: "p1",
        version: "2026-06-01T09:00:00.000Z",
        label: "Clear the car",
        targetAmount: "",
        targetDate: "2027-03-01",
      },
      options: POST,
    });
    await answer({ success: true });
    expect(screen.getByText("Month changed.")).toBeDefined();
  });

  it("removes the month", async () => {
    show(loan, [payoff]);
    fireEvent.click(within(section()).getByRole("button", { name: "Remove" }));
    expect(lastSent()).toMatchObject({
      fields: { intent: "delete-goal", goalId: "p1" },
      options: POST,
    });
    await answer({ success: true });
    expect(screen.getByText("Month removed.")).toBeDefined();
  });
});

describe("AccountDetailContainer: a goal saved before the account stopped taking them", () => {
  const old = goal({ accountId: "c1", targetAmount: 1500 });
  const current = { id: "c1", name: "Everyday", type: "Current", balance: 900 };

  it("changes it", () => {
    show(current, [old]);
    expect(screen.getByText("Goal: £1,500 in this account.")).toBeDefined();
    press("Change goal");
    type("Amount", "1800");
    press("Save changes");
    expect(lastSent()).toMatchObject({
      fields: { intent: "update-goal", goalId: "g1", label: "Boat", targetAmount: "1800" },
      options: POST,
    });
  });

  it("removes it", () => {
    show(current, [old]);
    press("Remove goal");
    expect(lastSent()).toMatchObject({
      fields: { intent: "delete-goal", goalId: "g1" },
      options: POST,
    });
  });
});

describe("AccountDetailContainer: the saved details", () => {
  it.each([null, undefined])(
    "opens the balance fields empty when the saved one is %s",
    (balance) => {
      show({ id: "s1", name: "Holiday saver", type: "Saving", balance });
      press("Update balance");
      expect(field("New balance").value).toBe("");
      expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
      press("Edit");
      expect(
        within(screen.getByRole("dialog")).getByLabelText<HTMLInputElement>("Balance").value,
      ).toBe("");
    },
  );

  it.each([
    [true, true],
    [false, false],
  ])("opens Edit with a child's money mark of %s as saved", (childMoney, checked) => {
    show({ ...saver, childMoney });
    press("Edit");
    expect(screen.getByRole<HTMLInputElement>("switch", { name: /child's money/ }).checked).toBe(
      checked,
    );
  });

  it.each([true, false])("opens Edit with money already held set to %s as saved", (heldBefore) => {
    show({ ...saver, heldBefore });
    press("Edit");
    expect(
      screen.getByRole<HTMLInputElement>("switch", { name: /already had this money/ }).checked,
    ).toBe(heldBefore);
  });

  it("sends that the money was new once the switch is turned off", () => {
    show({ ...saver, heldBefore: true });
    press("Edit");
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("switch", { name: /already had this money/ }));
    press("Save");
    expect(lastSent()?.fields).toMatchObject({ heldBefore: "false" });
  });

  it("shows another account's balance at once, not as a change to the last one", async () => {
    const { rerender } = show(saver);
    expect(screen.getByTestId("hero-figure").textContent).toContain("£2,000");
    router.loaderData = { account: otherSaver, accountDetails: [], goals: [] };
    rerender(<AccountDetailContainer />);
    expect(screen.getByTestId("hero-figure").textContent).toContain("£3,000");
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Rainy day"),
    );
  });
});

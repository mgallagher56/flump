import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import SavingsContainer from "./SavingsContainer";

/**
 * What the person sees, and what is sent, in the cases a mutation run showed
 * SavingsContainer.test.tsx does not check: goals saved and removed, missing data and the model.
 */

const router = vi.hoisted(() => ({
  loaderData: {} as object | undefined,
  /** Every save, in order, with a way to answer it on the fetcher that sent it. */
  sent: [] as Array<{ fields: object; options: object; answer: (data: object) => void }>,
}));

vi.mock("react-router", async () => {
  const { useState } = await vi.importActual<typeof import("react")>("react");
  return {
    ...(await vi.importActual<typeof import("react-router")>("react-router")),
    useInRouterContext: () => false,
    useLoaderData: () => router.loaderData,
    useNavigate: () => vi.fn(),
    useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
    useRouteLoaderData: () => undefined,
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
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

// The test page has no size, which the chart's own container warns about.
vi.mock("recharts", async () => ({
  ...(await vi.importActual<typeof import("recharts")>("recharts")),
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const holiday = {
  id: "s1",
  name: "Holiday saver",
  type: "Saving",
  balance: 2000,
  interestRate: 0,
  monthlyContribution: 100,
};
const unnamed = { id: "s2", name: "", type: "Saving", balance: 3000, interestRate: 5 };
const childs = { id: "c1", name: "For Sam", type: "Saving", balance: 700, childMoney: true };

const boat = {
  id: "g1",
  accountId: "s1",
  label: "Boat",
  targetAmount: 2400,
  targetDate: null,
  updatedAt: "2026-06-01T09:00:00.000Z",
};

const load = (accounts: Array<object>, more: object = {}) => {
  router.loaderData = { accounts, accountDetails: [], savingsBalance: 5000, ...more };
};

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const selectTab = (name: string) => {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab);
  fireEvent.click(tab);
};
const reset = () => screen.queryByRole("button", { name: "Reset to saved figures" });
const estimates = () => screen.queryByRole("link", { name: "See mortgage estimates" });
const OPTIONS = { method: "POST", action: "/app/savings" };
const lastSent = () => router.sent.at(-1);
const answer = (data: object) => act(async () => lastSent()?.answer(data));
const card = (label: string) => screen.getByText(label).closest<HTMLElement>("[data-kpi-card]");

beforeEach(() => {
  router.sent = [];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("SavingsContainer: what loaded", () => {
  it("shows the empty page when nothing loaded", () => {
    router.loaderData = undefined;
    render(<SavingsContainer />);
    expect(screen.getByText("No savings accounts yet")).toBeDefined();
  });

  it("shows the accounts and the total when that is all that loaded", () => {
    router.loaderData = { accounts: [holiday], savingsBalance: 2000 };
    render(<SavingsContainer />);
    expect(screen.getByTestId("hero-figure").textContent).toContain("£2,000");
    expect(screen.getByRole("link", { name: /Holiday saver/ })).toBeDefined();
  });

  it("says how the monthly saving and the interest are worked out", () => {
    load([holiday, unnamed]);
    render(<SavingsContainer />);
    fireEvent.click(within(card("Saved each month")).getByRole("button"));
    expect(screen.getByRole("dialog").textContent).toContain("£100");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    // £3,000 at 5%: £150.
    const interest = card("Interest earned over the next year");
    expect(interest.textContent).toContain("£150");
    fireEvent.click(within(interest).getByRole("button"));
    expect(screen.getByRole("dialog").textContent).toContain("£150");
  });

  it("lists a child's savings apart, and only when there are some", () => {
    load([holiday, childs]);
    const { unmount } = render(<SavingsContainer />);
    const list = screen.getByRole("region", { name: "Children's savings" });
    expect(list.textContent).toContain("For Sam");
    expect(list.textContent).not.toContain("Holiday saver");
    unmount();
    load([holiday]);
    render(<SavingsContainer />);
    expect(screen.queryByRole("region", { name: "Children's savings" })).toBeNull();
  });
});

describe("SavingsContainer: goals", () => {
  it("measures a goal from this month, against the person's savings", () => {
    load([holiday, unnamed], { goals: [boat] });
    render(<SavingsContainer />);
    const goals = screen.getByRole("list", { name: "Goals" }).textContent;
    expect(goals).toContain("£2,000 of £2,400 saved.");
    // £400 short at £100 a month: 4 months from June.
    expect(goals).toContain("Estimated time to reach it: 4 months, around October 2026.");
    // Savings of 2,000 + 3,000, less 2,400.
    expect(goals).toContain("Spent today, it would leave your savings at £2,600.");
  });

  it("offers every savings account for a new goal, then saves it on the one chosen", async () => {
    load([holiday, unnamed, childs]);
    render(<SavingsContainer />);
    press("Add a goal");
    const accounts = screen.getByLabelText<HTMLSelectElement>("Saving in");
    expect(
      within(accounts)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Choose an account", "Holiday saver", "Savings account", "For Sam"]);
    type("What are you saving for?", "Bike");
    type("Amount", "300");
    type("Saving in", "c1");
    press("Save goal");
    expect(router.sent.map(({ fields, options }) => ({ fields, options }))).toEqual([
      {
        fields: {
          intent: "create-goal",
          accountId: "c1",
          label: "Bike",
          targetAmount: "300",
          targetDate: "",
        },
        options: OPTIONS,
      },
    ]);
    await answer({ success: true });
    expect(screen.getByText("Goal saved.")).toBeDefined();
  });

  it("changes a goal at the version it was read", () => {
    load([holiday], { goals: [boat] });
    render(<SavingsContainer />);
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
      },
      options: OPTIONS,
    });
  });

  it("removes the goal pressed, and says when it could not", async () => {
    load([holiday], { goals: [boat, { ...boat, id: "g2", label: "Car" }] });
    render(<SavingsContainer />);
    press("Remove Car");
    expect(lastSent()).toMatchObject({
      fields: { intent: "delete-goal", goalId: "g2" },
      options: OPTIONS,
    });
    await answer({ success: false, error: "That goal is still here." });
    expect(screen.getByRole("alert").textContent).toBe("That goal is still here.");
  });
});

describe("SavingsContainer: the model", () => {
  it("offers a reset only once a figure has moved, in either tool", () => {
    load([holiday]);
    render(<SavingsContainer />);
    expect(reset()).toBeNull();
    selectTab("Time to a target");
    expect(reset()).toBeNull();
    type("Target amount input", "31000");
    expect(reset()).not.toBeNull();
  });

  it("links to mortgage estimates from Time to a target only", () => {
    load([holiday]);
    render(<SavingsContainer />);
    expect(estimates()).toBeNull();
    selectTab("Time to a target");
    expect(estimates()?.getAttribute("href")).toBe("/app/mortgage-estimates");
  });

  it("never links to mortgage estimates outside the UK", () => {
    load([holiday]);
    render(<SavingsContainer />, { wrapper: OutsideUk });
    selectTab("Time to a target");
    expect(screen.getByLabelText("Target amount input")).toBeDefined();
    expect(estimates()).toBeNull();
  });
});

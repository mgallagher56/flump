import type { SavingsGoalView } from "@flump/finance-engine";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { GoalCard } from "./GoalCard";

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;

const view = (overrides: Partial<SavingsGoalView> = {}): SavingsGoalView => ({
  id: "g1",
  accountId: "a1",
  accountName: "Holiday pot",
  label: "Holiday",
  target: 3000,
  targetDate: "2027-06-01",
  saved: 2000,
  remaining: 1000,
  percent: 66,
  time: { status: "months", months: 4, reachBy: { month: 4, year: 2027 } },
  afterToday: 4000,
  afterAtReach: 5000,
  ...overrides,
});

const renderCard = (v: SavingsGoalView, props: { showAccount?: boolean } = {}) => {
  const onChange = vi.fn();
  const onRemove = vi.fn();
  customRender(
    <ul>
      <GoalCard onChange={onChange} onRemove={onRemove} pounds={pounds} view={v} {...props} />
    </ul>,
  );
  return { onChange, onRemove };
};

describe("GoalCard", () => {
  it("shows progress, the estimate, the date set and savings with the goal spent", () => {
    renderCard(view());
    expect(screen.getByText("Holiday")).toBeTruthy();
    expect(screen.getByText("£2,000 of £3,000 saved.")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Holiday" }).getAttribute("aria-valuenow")).toBe(
      "66",
    );
    expect(
      screen.getByText("Estimated time to reach it: 4 months, around April 2027."),
    ).toBeTruthy();
    expect(screen.getByText("You set this for June 2027.")).toBeTruthy();
    expect(screen.getByText("Spent today, it would leave your savings at £4,000.")).toBeTruthy();
    expect(screen.getByText("Spent in April 2027, your savings could be £5,000.")).toBeTruthy();
  });

  it("names the account only when asked", () => {
    // The test setup renders Link as its children, so the name stands in for the link.
    renderCard(view(), { showAccount: true });
    expect(screen.getByText("Holiday pot")).toBeTruthy();
  });

  it("leaves out the account, the bar and the spending lines for a goal with no amount", () => {
    renderCard(
      view({
        target: null,
        remaining: null,
        percent: null,
        time: { status: "no-amount" },
        afterToday: null,
        afterAtReach: null,
        targetDate: null,
      }),
    );
    expect(screen.queryByText("Holiday pot")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("Set an amount to see how long it could take.")).toBeTruthy();
    expect(screen.queryByText(/Spent/)).toBeNull();
  });

  it("changes and removes the goal it shows", async () => {
    const { onChange, onRemove } = renderCard(view());
    await userEvent.click(screen.getByRole("button", { name: "Change Holiday" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove Holiday" }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onRemove).toHaveBeenCalledOnce();
  });
});

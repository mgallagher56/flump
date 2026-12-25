import type { AccountGoalDto } from "@flump/api-contract";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { expectNotSaved, InExample } from "~/testUtils/inExample";
import { AccountGoalSection } from "./AccountGoalSection";

const makeGoal = (overrides: Partial<AccountGoalDto> = {}): AccountGoalDto => ({
  id: "g-1",
  accountId: "a-1",
  targetAmount: 50,
  targetDate: "2027-06-01",
  label: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

describe("AccountGoalSection", () => {
  it("renders nothing without a saved goal, since this account takes no new ones", () => {
    const { container } = render(
      <AccountGoalSection
        currentBalance={100}
        goals={[]}
        isLiability={false}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
    );
    expect(container.textContent).toBe("");
    expect(screen.queryByRole("button", { name: "Set a goal" })).toBeNull();
  });

  it("in an example says nothing is saved, and opens no form", () => {
    render(
      <AccountGoalSection
        currentBalance={100}
        goals={[makeGoal()]}
        isLiability={false}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
      { wrapper: InExample },
    );
    expectNotSaved(screen.getByRole("button", { name: "Change goal" }));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("lists every saved goal", () => {
    render(
      <AccountGoalSection
        currentBalance={100}
        goals={[
          makeGoal({ id: "g-1", targetAmount: 50 }),
          makeGoal({ id: "g-2", targetAmount: 70, targetDate: null }),
        ]}
        isLiability={false}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
    );
    expect(
      [
        screen.getByTestId("account-goal-summary-g-1"),
        screen.getByTestId("account-goal-summary-g-2"),
      ].map((el) => el.textContent),
    ).toEqual(["Goal: £50 in this account by June 2027.", "Goal: £70 in this account."]);
  });

  it("uses identical wording for £50 and £50,000 goals (N4)", () => {
    const { rerender } = render(
      <AccountGoalSection
        currentBalance={20}
        goals={[makeGoal({ targetAmount: 50, targetDate: "2027-06-01" })]}
        isLiability={false}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
    );
    expect(screen.getByTestId("account-goal-summary-g-1").textContent).toBe(
      "Goal: £50 in this account by June 2027.",
    );

    rerender(
      <AccountGoalSection
        currentBalance={20}
        goals={[makeGoal({ targetAmount: 50_000, targetDate: "2027-06-01" })]}
        isLiability={false}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
    );
    expect(screen.getByTestId("account-goal-summary-g-1").textContent).toBe(
      "Goal: £50,000 in this account by June 2027.",
    );
  });

  it("shows paid off progress for debts and Balance changed for rising balances", () => {
    const { rerender } = render(
      <AccountGoalSection
        currentBalance={200}
        earliestRecord={{ value: 2000, month: 1, year: 2026 }}
        goals={[makeGoal({ targetAmount: 0, targetDate: "2027-03-01" })]}
        isLiability={true}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
    );
    expect(screen.getByTestId("account-goal-progress").textContent).toBe(
      "£1,800 paid off since January.",
    );

    rerender(
      <AccountGoalSection
        currentBalance={2300}
        earliestRecord={{ value: 2000, month: 1, year: 2026 }}
        goals={[makeGoal({ targetAmount: 0, targetDate: "2027-03-01" })]}
        isLiability={true}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
    );
    expect(screen.getByTestId("account-goal-progress").textContent).toBe(
      "Balance changed by +\u2060£300 since January.",
    );
  });

  it("changes nothing on screen when a goal date has passed and is unreached (N3)", () => {
    render(
      <AccountGoalSection
        currentBalance={25}
        goals={[makeGoal({ targetAmount: 500, targetDate: "2020-01-01" })]}
        isLiability={false}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
    );
    expect(screen.queryByTestId("account-goal-reached-g-1")).toBeNull();
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/missed|overdue|behind|failed|lost/i);
  });

  it("shows one plain dated fact line when a goal is reached (W6)", () => {
    render(
      <AccountGoalSection
        currentBalance={0}
        goals={[makeGoal({ targetAmount: 0, targetDate: "2027-03-01" })]}
        isLiability={true}
        onRemove={vi.fn()}
        onSave={vi.fn()}
        status="idle"
      />,
    );
    expect(screen.getByTestId("account-goal-reached-g-1").textContent).toBe(
      "Balance £0. You set this goal for March 2027.",
    );
  });

  it("shows Goal changed. after updating an existing goal and removes without a guilt prompt", async () => {
    const onSave = vi.fn();
    const onRemove = vi.fn();
    const { rerender } = render(
      <AccountGoalSection
        currentBalance={100}
        goals={[makeGoal({ targetAmount: 500 })]}
        isLiability={false}
        onRemove={onRemove}
        onSave={onSave}
        status="idle"
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Change goal" }));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onSave.mock.calls[0]?.[1]).toEqual({
      accountId: "a-1",
      label: null,
      targetAmount: 500,
      targetDate: "2027-06-01",
    });

    rerender(
      <AccountGoalSection
        currentBalance={100}
        goals={[makeGoal({ targetAmount: 500 })]}
        isLiability={false}
        onRemove={onRemove}
        onSave={onSave}
        status="succeeded"
      />,
    );
    expect(screen.getByTestId("account-goal-status").textContent).toBe("Goal changed.");
    expect(document.activeElement).toBe(screen.getByTestId("account-goal-status"));

    await userEvent.click(screen.getByRole("button", { name: "Remove goal" }));
    expect(onRemove).toHaveBeenCalledOnce();
    expect(onRemove.mock.calls[0]?.[0]).toMatchObject({ id: "g-1" });
  });
});

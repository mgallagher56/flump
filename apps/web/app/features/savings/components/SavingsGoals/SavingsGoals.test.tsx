import type { AccountGoalDto } from "@flump/api-contract";
import { selectSavingsGoals } from "@flump/finance-engine";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { expectNotSaved, InExample } from "~/testUtils/inExample";
import { SavingsGoals } from "./SavingsGoals";
import type { SavingsGoalsProps } from "./SavingsGoals";

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;

const record = (overrides: Partial<AccountGoalDto> = {}): AccountGoalDto => ({
  id: "g1",
  accountId: "a1",
  targetAmount: 3000,
  targetDate: null,
  label: "Holiday",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  ...overrides,
});

const accounts = [
  { id: "a1", name: "Holiday pot", type: "Saving", balance: 2000, monthlyContribution: 250 },
  { id: "a2", name: "Rainy day", type: "Saving", balance: 5000 },
];

function renderGoals(records: Array<AccountGoalDto>, props: Partial<SavingsGoalsProps> = {}) {
  const handlers = { onCreate: vi.fn(), onUpdate: vi.fn(), onRemove: vi.fn() };
  const figures = selectSavingsGoals({
    accounts,
    details: [],
    goals: records,
    today: { month: 12, year: 2026 },
  });
  const view = customRender(
    <SavingsGoals
      accounts={accounts.map(({ id, name }) => ({ id, name }))}
      figures={figures}
      pounds={pounds}
      records={records}
      showAccount
      status="idle"
      {...handlers}
      {...props}
    />,
  );
  return { ...handlers, ...view };
}

describe("SavingsGoals", () => {
  it("invites a first goal when there is none", () => {
    renderGoals([]);
    expect(screen.getByText("Add a goal to see how long it could take.")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Goals" })).toBeNull();
  });

  it("in an example says nothing is saved, and opens no form", () => {
    customRender(
      <InExample>
        <SavingsGoals
          accounts={[{ id: "a1", name: "Holiday pot" }]}
          figures={selectSavingsGoals({
            accounts,
            details: [],
            goals: [],
            today: { month: 12, year: 2026 },
          })}
          pounds={pounds}
          records={[]}
          showAccount
          status="idle"
          onCreate={vi.fn()}
          onRemove={vi.fn()}
          onUpdate={vi.fn()}
        />
      </InExample>,
    );
    expectNotSaved(screen.getByRole("button", { name: "Add a goal" }));
    expect(screen.queryByLabelText("Amount")).toBeNull();
  });

  it("adds a goal on the chosen account", async () => {
    const { onCreate } = renderGoals([]);
    await userEvent.click(screen.getByRole("button", { name: "Add a goal" }));
    await userEvent.type(screen.getByLabelText("What are you saving for?"), "New sofa");
    await userEvent.type(screen.getByLabelText("Amount"), "900");
    await userEvent.selectOptions(screen.getByLabelText("Saving in"), "a2");
    await userEvent.click(screen.getByRole("button", { name: "Save goal" }));
    expect(onCreate).toHaveBeenCalledWith({
      accountId: "a2",
      label: "New sofa",
      targetAmount: 900,
      targetDate: null,
    });
  });

  it("offers no Add a goal without an account to put it on", () => {
    renderGoals([], { accounts: [] });
    expect(screen.queryByRole("button", { name: "Add a goal" })).toBeNull();
  });

  it("lists goals with their figures and says what spending them all leaves", () => {
    renderGoals([record(), record({ id: "g2", label: "Bike", targetAmount: 1000 })]);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("£2,000 of £3,000 saved.")).toBeTruthy();
    // 7,000 saved less 3,000 and 1,000 is 3,000.
    expect(screen.getByTestId("goals-summary").textContent).toBe(
      "With every goal spent today, your savings would be £3,000.",
    );
  });

  it("leaves out the all-goals line with one goal, where it repeats the goal's own line", () => {
    renderGoals([record()]);
    expect(screen.queryByTestId("goals-summary")).toBeNull();
  });

  it("changes a goal from its saved values and removes one", async () => {
    const saved = record();
    const { onUpdate, onRemove, rerender } = renderGoals([saved]);
    await userEvent.click(screen.getByRole("button", { name: "Change Holiday" }));
    const amount = screen.getByLabelText("Amount");
    await userEvent.clear(amount);
    await userEvent.type(amount, "3500");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onUpdate).toHaveBeenCalledWith(saved, {
      accountId: "a1",
      label: "Holiday",
      targetAmount: 3500,
      targetDate: null,
    });

    const figures = selectSavingsGoals({
      accounts,
      details: [],
      goals: [saved],
      today: { month: 12, year: 2026 },
    });
    rerender(
      <SavingsGoals
        accounts={[]}
        figures={figures}
        onCreate={vi.fn()}
        onRemove={onRemove}
        onUpdate={onUpdate}
        pounds={pounds}
        records={[saved]}
        showAccount
        status="succeeded"
      />,
    );
    expect(screen.getByRole("status").textContent).toBe("Goal changed.");
    // The form has gone, so focus is on the line that says the change went through.
    expect(document.activeElement).toBe(screen.getByRole("status"));
    await userEvent.click(screen.getByRole("button", { name: "Remove Holiday" }));
    expect(onRemove).toHaveBeenCalledWith(saved);
  });
});

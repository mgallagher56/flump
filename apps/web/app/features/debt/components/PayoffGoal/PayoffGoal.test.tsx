import type { AccountGoalDto } from "@flump/api-contract";
import { selectPayoffGoal } from "@flump/finance-engine";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { expectNotSaved, InExample } from "~/testUtils/inExample";
import { PayoffGoal } from "./PayoffGoal";
import type { PayoffGoalProps } from "./PayoffGoal";

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;
const NOW = new Date("2026-12-15T12:00:00Z");
const TODAY = { month: 12, year: 2026 };

const goal = (overrides: Partial<AccountGoalDto> = {}): AccountGoalDto => ({
  id: "g1",
  accountId: "a1",
  targetAmount: null,
  targetDate: "2027-12-01",
  label: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  ...overrides,
});

function renderGoal(props: Partial<PayoffGoalProps> = {}) {
  const handlers = { onSet: vi.fn(), onChange: vi.fn(), onRemove: vi.fn(), onOpen: vi.fn() };
  const view = customRender(
    <PayoffGoal
      goal={null}
      outcome={null}
      pounds={pounds}
      status="idle"
      today={TODAY}
      {...handlers}
      {...props}
    />,
  );
  return { ...handlers, ...view };
}

const choose = async (month: string, year: string) => {
  await userEvent.selectOptions(screen.getByLabelText("Month"), month);
  await userEvent.selectOptions(screen.getByLabelText("Year"), year);
  await userEvent.click(screen.getByRole("button", { name: "Save month" }));
};

describe("PayoffGoal", () => {
  it("offers a month when none is set", () => {
    renderGoal();
    expect(
      screen.getByText("Pick a month to see the monthly payment it takes to clear this."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Change month" })).toBeNull();
  });

  it("in an example says nothing is saved, and opens no form", () => {
    customRender(
      <InExample>
        <PayoffGoal
          goal={null}
          outcome={null}
          pounds={pounds}
          status="idle"
          today={TODAY}
          onChange={vi.fn()}
          onRemove={vi.fn()}
          onSet={vi.fn()}
        />
      </InExample>,
    );
    expectNotSaved(screen.getByRole("button", { name: "Set a month" }));
    expect(screen.queryByLabelText("Month")).toBeNull();
  });

  it("saves the first day of the chosen month", async () => {
    const { onSet } = renderGoal();
    await userEvent.click(screen.getByRole("button", { name: "Set a month" }));
    await choose("March", "2028");
    expect(onSet).toHaveBeenCalledWith("2028-03-01");
  });

  it("refuses this month and asks for both lists", async () => {
    const { onSet } = renderGoal();
    await userEvent.click(screen.getByRole("button", { name: "Set a month" }));
    await userEvent.click(screen.getByRole("button", { name: "Save month" }));
    expect(screen.getByText("Choose a month and a year.")).toBeTruthy();
    // December 2026 is this month: no payments are left before it.
    await choose("December", "2026");
    expect(screen.getByText("Choose a month after this one.")).toBeTruthy();
    expect(onSet).not.toHaveBeenCalled();
    // January 2027 is the first month after it.
    await choose("January", "2027");
    expect(onSet).toHaveBeenCalledWith("2027-01-01");
  });

  it("shows what it takes against the saved payment", () => {
    const saved = goal();
    renderGoal({
      goal: saved,
      // £1,200 at 0%, 12 months: £100 a month; £50 saved is £50 short.
      outcome: selectPayoffGoal({
        debt: { id: "a1", name: "Card", balance: 1200, apr: 0, monthlyPayment: 50 },
        targetDate: saved.targetDate,
        now: NOW,
      }),
    });
    expect(screen.getByText("December 2027")).toBeTruthy();
    expect(
      screen.getByText("To clear it by December 2027: about £100 a month for 12 months."),
    ).toBeTruthy();
    expect(
      screen.getByText("That is £50 a month more than the £50 saved as your payment."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Set a month" })).toBeNull();
  });

  it("says the note only with a worked-out payment", () => {
    const saved = goal();
    const { rerender } = renderGoal({
      goal: saved,
      note: "Lenders note.",
      outcome: { status: "no-apr" },
    });
    expect(screen.queryByText("Lenders note.")).toBeNull();
    rerender(
      <PayoffGoal
        goal={saved}
        note="Lenders note."
        onChange={vi.fn()}
        onRemove={vi.fn()}
        onSet={vi.fn()}
        outcome={selectPayoffGoal({
          debt: { id: "a1", name: "Card", balance: 1200, apr: 0, monthlyPayment: null },
          targetDate: saved.targetDate,
          now: NOW,
        })}
        pounds={pounds}
        status="idle"
        today={TODAY}
      />,
    );
    expect(screen.getByText("Lenders note.")).toBeTruthy();
  });

  it("changes the month, starting from the saved one", async () => {
    const saved = goal();
    const { onChange } = renderGoal({ goal: saved, outcome: { status: "no-apr" } });
    await userEvent.click(screen.getByRole("button", { name: "Change month" }));
    expect(screen.getByLabelText("Month")).toHaveProperty("value", "12");
    expect(screen.getByLabelText("Year")).toHaveProperty("value", "2027");
    await choose("June", "2029");
    expect(onChange).toHaveBeenCalledWith(saved, "2029-06-01");
  });

  it("starts a passed month's change on its own year", async () => {
    renderGoal({ goal: goal({ targetDate: "2025-03-01" }), outcome: { status: "date-passed" } });
    expect(
      screen.getByText("March 2025 has passed. Pick a later month to see what it takes."),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Change month" }));
    expect(screen.getByLabelText("Year")).toHaveProperty("value", "2025");
  });

  it("removes the month and says so once saved", async () => {
    const saved = goal();
    const { onRemove, rerender } = renderGoal({ goal: saved, outcome: { status: "no-apr" } });
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledWith(saved);
    rerender(
      <PayoffGoal
        goal={null}
        onChange={vi.fn()}
        onRemove={vi.fn()}
        onSet={vi.fn()}
        outcome={null}
        pounds={pounds}
        status="succeeded"
        today={TODAY}
      />,
    );
    expect(screen.getByText("Month removed.")).toBeTruthy();
  });
});

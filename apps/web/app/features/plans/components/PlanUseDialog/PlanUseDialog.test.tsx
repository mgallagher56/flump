import { EDITOR } from "@flump/copy/budget";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import { PLAN_USE } from "@flump/copy/planAChange";
import type { PlanChange } from "@flump/finance-engine/plans";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError, kindFromStatus } from "~/services/backend-error";
import {
  BUDGET_ROWS,
  CAR_CHANGE,
  PAY,
  PAY_STOP,
  PLAN_ID,
  RENT,
  RENT_CHANGE,
  TODAY,
} from "../../plans.fixtures";
import { PlanUseDialog } from "./PlanUseDialog";
import type { PlanUseDialogProps } from "./PlanUseDialog";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00Z`) });
});
afterEach(() => {
  vi.useRealTimers();
});

const setup = (change: PlanChange | null, over: Partial<PlanUseDialogProps> = {}) => {
  const props = {
    request: { planId: PLAN_ID, changeId: change?.id ?? "left", change, failed: false },
    entries: BUDGET_ROWS,
    canSetBills: false,
    canSetDates: true,
    onAdd: vi.fn<PlanUseDialogProps["onAdd"]>(async () => undefined),
    onUpdate: vi.fn<PlanUseDialogProps["onUpdate"]>(async () => undefined),
    onSaved: vi.fn<PlanUseDialogProps["onSaved"]>(),
    onClose: vi.fn<() => void>(),
    ...over,
  };
  render(<PlanUseDialog {...props} />);
  return { ...props, user: userEvent.setup() };
};
const save = () => screen.getByRole("button", { name: "Save" });
const amount = () => screen.getByRole<HTMLInputElement>("textbox", { name: /Amount/ });
const refusal = (status: number) =>
  new BackendError(kindFromStatus(status), "/budget-entries", status);

describe("<PlanUseDialog />", () => {
  it("opens a new line filled in and unsaved, then saves what the form holds", async () => {
    const { user, onAdd, onSaved } = setup(CAR_CHANGE);
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: /Name/ }).value).toBe("Car");
    expect(amount().value).toBe("4,000");
    expect(screen.getByTestId("plan-use-dates").textContent).toContain("April 2027");
    expect(onAdd).not.toHaveBeenCalled();

    await user.clear(amount());
    await user.type(amount(), "3800");
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("expenses", PLAN_USE.used));
    expect(onAdd).toHaveBeenCalledWith(
      {
        name: "Car",
        category: "expenses",
        amount: 3800,
        frequency: "monthly",
        isIncome: false,
        isEssential: false,
        isPrimaryIncome: false,
        isDefault: false,
        notes: null,
        ownership: "sole",
        sharePercent: null,
        startMonth: "2027-04",
        endMonth: "2027-04",
        amountChanges: [],
        fromPlan: { planId: PLAN_ID, changeId: CAR_CHANGE.id },
      },
      { idempotencyKey: expect.any(String) },
    );
  });

  it("opens a cost paid in one month as one that happens once, where the budget can hold one", async () => {
    const { user, onAdd, onSaved } = setup(CAR_CHANGE, { canSetBills: true });
    expect(screen.queryByRole("combobox", { name: EDITOR.frequency })).toBeNull();
    await user.click(screen.getByTestId("plan-use-once-btn"));
    const total = screen
      .getAllByRole<HTMLInputElement>("textbox", { name: /£|Amount|Total/ })
      .at(-1);
    expect(total?.value).toBe("4,000");
    await user.click(screen.getByRole("button", { name: "Cancel", description: "" }));
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const saved = {
      amount: 4000,
      frequency: "annual",
      oneOff: true,
      startMonth: "2027-04",
      endMonth: "2027-04",
      fromPlan: { planId: PLAN_ID, changeId: CAR_CHANGE.id },
    };
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining(saved), {
      idempotencyKey: expect.any(String),
    });
  });

  it("opens the saved line with its new amount from its month, and leaves today's alone", async () => {
    const { user, onUpdate } = setup(RENT_CHANGE);
    expect(amount().value).toBe("1,850");
    expect(screen.getByTestId("plan-use-dates").textContent).toContain("June 2027");
    await user.click(save());
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith(RENT, {
      name: "Rent",
      amount: 1850,
      frequency: "monthly",
      isEssential: true,
      notes: null,
      startMonth: null,
      endMonth: null,
      amountChanges: [{ month: "2027-06", amount: 1950 }],
      fromPlan: { planId: PLAN_ID, changeId: RENT_CHANGE.id },
    });
  });

  it("keeps an amount set in Dates from this month on, and what was typed before it", async () => {
    const { user, onUpdate } = setup(RENT_CHANGE);
    await user.clear(amount());
    await user.type(amount(), "1900");
    await user.click(screen.getByTestId("plan-use-dates-btn"));
    await user.selectOptions(await screen.findByLabelText("From, month"), "01");
    const changed = screen.getByLabelText("New amount");
    await user.clear(changed);
    await user.type(changed, "2000");
    await user.click(screen.getByRole("button", { name: "Save dates" }));
    await waitFor(() => expect(amount().value).toBe("2,000"));
    await user.click(save());
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith(
      RENT,
      expect.objectContaining({
        amount: 1900,
        amountChanges: [{ month: "2027-01", amount: 2000 }],
      }),
    );
  });

  it("ends a line that stops in the month before", async () => {
    const { user, onUpdate } = setup(PAY_STOP);
    await user.click(save());
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith(PAY, expect.objectContaining({ endMonth: "2027-02" }));
  });

  it("saves nothing when it is closed", async () => {
    const { user, onAdd, onClose } = setup(CAR_CHANGE);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it.each([
    [409, PLAN_USE.alreadyUsed],
    [412, CONFLICT_MESSAGE],
    [503, EDITOR.addFailed],
  ])("keeps what was typed after a %i, and says why", async (status, words) => {
    const onAdd = vi
      .fn<PlanUseDialogProps["onAdd"]>(async () => undefined)
      .mockRejectedValueOnce(refusal(status));
    const { user, onSaved } = setup(CAR_CHANGE, { onAdd });
    await user.click(save());
    expect((await screen.findByRole("alert")).textContent).toContain(words);
    expect(amount().value).toBe("4,000");
    expect(onSaved).not.toHaveBeenCalled();
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(onAdd.mock.calls[1]).toEqual(onAdd.mock.calls[0]);
  });

  it.each<[string, PlanChange | null, string]>([
    ["has left its plan", null, PLAN_USE.alreadyUsed],
    ["is about a line that has gone", { ...PAY_STOP, line: { entryId: "gone" } }, PLAN_USE.gone],
    [
      "is about a figure kept elsewhere",
      { ...PAY_STOP, line: { link: "take_home" } },
      PLAN_USE.elsewhere.take_home,
    ],
  ])("says so, with no form, when the change %s", (_name, change, words) => {
    setup(change);
    expect(screen.getByRole("dialog").textContent).toContain(words);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
});

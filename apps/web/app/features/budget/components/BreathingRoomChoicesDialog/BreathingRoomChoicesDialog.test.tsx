import { BREATHING_ROOM_CHOICES } from "@flump/copy/budget";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { BudgetEntry } from "~/types/budget";
import { BreathingRoomChoicesDialog } from "./BreathingRoomChoicesDialog";
import type { BreathingRoomChoicesDialogProps } from "./BreathingRoomChoicesDialog";

const entry = (over: Partial<BudgetEntry>): BudgetEntry => ({
  id: "e",
  userId: "u",
  category: "bills",
  name: "Entry",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isPrimaryIncome: false,
  isEssential: true,
  notes: null,
  isDefault: false,
  ownership: "sole",
  sharePercent: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...over,
});

const ENTRIES = [
  entry({ id: "rent", category: "housing", name: "Rent", amount: 1200 }),
  entry({ id: "food", category: "food", name: "Groceries", amount: 300 }),
  entry({ id: "car", category: "debt", name: "Car loan", amount: 250, isEssential: false }),
  entry({ id: "gym", category: "expenses", name: "Gym", amount: 40, isEssential: false }),
  entry({ id: "salary", category: "income", name: "Salary", amount: 2500, isIncome: true }),
  entry({ id: "lodger", category: "income", name: "Lodger", amount: 600, isIncome: true }),
];

const ACCOUNTS = [
  { id: "cur", name: "Current", type: "Current", balance: 1000 },
  { id: "isa", name: "Stocks ISA", type: "Investment", balance: 9000 },
  { id: "pot", name: "Workplace pension", type: "Pension", balance: 40_000 },
];

const setup = (props: Partial<BreathingRoomChoicesDialogProps> = {}) => {
  const onSaveChoices = props.onSaveChoices ?? vi.fn().mockResolvedValue(undefined);
  const saveEssential = vi.fn<(id: string, on: boolean) => Promise<void>>().mockResolvedValue();
  render(
    <BreathingRoomChoicesDialog
      accountDetails={[]}
      accounts={ACCOUNTS}
      choices={{ excludedAccountIds: [], keptIncomeIds: [] }}
      entries={ENTRIES}
      essentialSaverFor={(e) => (on: boolean) => saveEssential(e.id, on)}
      onSaveChoices={onSaveChoices}
      {...props}
    />,
  );
  const trigger = screen.getByRole("button", { name: BREATHING_ROOM_CHOICES.title });
  expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: BREATHING_ROOM_CHOICES.title });
  return { dialog, onSaveChoices, saveEssential };
};

const box = (id: string): HTMLInputElement => {
  const el = document.getElementById(id);
  if (!(el instanceof HTMLInputElement)) {
    throw new Error(`no input ${id}`);
  }
  return el;
};

describe("<BreathingRoomChoicesDialog />", () => {
  it("opens from the pencil, with every account ticked and no income kept by default", () => {
    const { dialog } = setup();
    // The pension is never offered: only current, savings and investment accounts.
    expect(box("breathing-room-account-cur").checked).toBe(true);
    expect(box("breathing-room-account-isa").checked).toBe(true);
    expect(dialog.querySelector("#breathing-room-account-pot")).toBeNull();
    expect(box("breathing-room-income-salary").checked).toBe(false);
    expect(box("breathing-room-income-lodger").checked).toBe(false);
  });

  it("shows the saved choices", () => {
    setup({ choices: { excludedAccountIds: ["isa"], keptIncomeIds: ["lodger"] } });
    expect(box("breathing-room-account-isa").checked).toBe(false);
    expect(box("breathing-room-account-cur").checked).toBe(true);
    expect(box("breathing-room-income-lodger").checked).toBe(true);
  });

  it("saves an account left out, then drawn on again, as the full list each time", async () => {
    const { onSaveChoices } = setup();
    fireEvent.click(box("breathing-room-account-isa"));
    await waitFor(() =>
      expect(onSaveChoices).toHaveBeenLastCalledWith({ breathingRoomExcludedAccountIds: ["isa"] }),
    );
    expect(box("breathing-room-account-isa").checked).toBe(false);
    fireEvent.click(box("breathing-room-account-isa"));
    await waitFor(() =>
      expect(onSaveChoices).toHaveBeenLastCalledWith({ breathingRoomExcludedAccountIds: [] }),
    );
  });

  it("saves an income line kept", async () => {
    const { onSaveChoices } = setup();
    fireEvent.click(box("breathing-room-income-lodger"));
    await waitFor(() =>
      expect(onSaveChoices).toHaveBeenLastCalledWith({ breathingRoomKeptIncomeIds: ["lodger"] }),
    );
    expect(box("breathing-room-income-lodger").checked).toBe(true);
  });

  it("saves only ids of accounts and income lines it lists, dropping ones since deleted", async () => {
    // "closed" and "old-pay" no longer exist: saving one change sends neither back, so the stored
    // lists never grow with ids that name nothing.
    const { onSaveChoices } = setup({
      choices: { excludedAccountIds: ["closed", "isa"], keptIncomeIds: ["old-pay"] },
    });
    fireEvent.click(box("breathing-room-account-cur"));
    await waitFor(() =>
      expect(onSaveChoices).toHaveBeenLastCalledWith({
        breathingRoomExcludedAccountIds: ["isa", "cur"],
      }),
    );
    fireEvent.click(box("breathing-room-income-lodger"));
    await waitFor(() =>
      expect(onSaveChoices).toHaveBeenLastCalledWith({ breathingRoomKeptIncomeIds: ["lodger"] }),
    );
  });

  it("puts a choice back and says so when the save fails", async () => {
    const { dialog } = setup({ onSaveChoices: vi.fn().mockRejectedValue(new Error("down")) });
    fireEvent.click(box("breathing-room-income-lodger"));
    await waitFor(() =>
      expect(within(dialog).getByRole("alert").textContent).toContain(
        BREATHING_ROOM_CHOICES.saveFailed,
      ),
    );
    expect(box("breathing-room-income-lodger").checked).toBe(false);
  });

  it("changes an entry's Essential flag through the entry's own save, and a debt payment always counts", async () => {
    const { dialog, saveEssential } = setup();
    const gym = box("breathing-room-essential-gym");
    expect(gym.getAttribute("role")).toBe("switch");
    expect(gym.checked).toBe(false);
    fireEvent.click(gym);
    await waitFor(() => expect(saveEssential).toHaveBeenCalledWith("gym", true));
    // A debt payment has no switch: it always counts, whatever its flag.
    const car = dialog.querySelector("#breathing-room-essential-car");
    expect(car?.tagName).toBe("DIV");
    expect(car?.textContent).toContain("Debt payments are always counted");
  });

  it("shows a row with no saved entry behind it without a switch", () => {
    setup({ essentialSaverFor: () => null });
    const food = document.getElementById("breathing-room-essential-food");
    expect(food?.tagName).toBe("DIV");
    expect(food?.textContent).toContain("Counted");
  });
});

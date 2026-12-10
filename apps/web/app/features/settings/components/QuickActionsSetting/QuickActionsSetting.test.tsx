import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import {
  placeQuickAction,
  QUICK_ACTIONS_DESCRIPTION,
  QUICK_ACTIONS_ERROR,
  QuickActionsSetting,
} from "./QuickActionsSetting";
import type { QuickActionsSettingProps } from "./QuickActionsSetting";

const toast = vi.fn();
vi.mock("@repo/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/ui")>()),
  useOptionalToast: () => ({ toast }),
}));

const setup = (props: Partial<QuickActionsSettingProps> = {}) => {
  const onSave = props.onSave ?? vi.fn().mockResolvedValue(undefined);
  const utils = render(
    <QuickActionsSetting enabledPages={[]} quickActions={null} onSave={onSave} {...props} />,
  );
  return { onSave, ...utils };
};

const SLOTS = ["First action", "Second action", "Third action", "Fourth action"];
const slot = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
const labels = () => Array.from(slot("First action").options).map((o) => o.textContent);
const values = () => SLOTS.map((name) => slot(name).value);

describe("<QuickActionsSetting />", () => {
  beforeEach(() => toast.mockClear());

  test("a Quick actions section anchored where the menu's link points, saying what the plus does", () => {
    setup();
    const section = screen.getByRole("region", { name: "Quick actions" });
    expect(section.id).toBe("settings-quick-actions");
    expect(section.textContent).toContain(QUICK_ACTIONS_DESCRIPTION);
    expect(QUICK_ACTIONS_DESCRIPTION).toMatch(/^On a phone, the round plus button above the bar/);
  });

  test("nothing saved: the default actions, an empty fourth slot, and the default button off", () => {
    setup();
    expect(values()).toEqual(["addExpense", "addAccount", "checkIn", ""]);
    expect(screen.getByRole("button", { name: "Use the default actions" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  test("offers None and every action, marking ones whose page is switched off", () => {
    setup({ enabledPages: ["accounts", "budget"] });
    expect(labels()).toEqual([
      "None",
      "Add an account",
      "Add an expense",
      "Start monthly check-in",
      "Add a debt (switched off)",
      "Add a pension pot (switched off)",
      "Add a savings account (switched off)",
    ]);
  });

  test("offers Log work only to people who work for themselves, or when already picked", () => {
    const employed = setup();
    expect(labels()).not.toContain("Log work");
    employed.unmount();
    const selfEmployed = setup({ selfEmployed: true });
    expect(labels()).toContain("Log work");
    selfEmployed.unmount();
    const withTax = setup({ enabledPages: ["accounts", "tax"] });
    expect(labels()).toContain("Log work");
    withTax.unmount();
    setup({ quickActions: ["logWork"] });
    expect(labels()).toContain("Log work (switched off)");
    expect(screen.getByTestId("quick-actions-switched-off").textContent).toMatch(/switched off/);
  });

  test("saves an action in an empty slot straight away and says Saved", async () => {
    const { onSave } = setup();
    await userEvent.selectOptions(slot("Fourth action"), "addDebt");
    expect(onSave).toHaveBeenCalledWith({
      quickActions: ["addExpense", "addAccount", "checkIn", "addDebt"],
    });
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Saved", tone: "positive" }));
    expect(values()).toEqual(["addExpense", "addAccount", "checkIn", "addDebt"]);
  });

  test("None takes an action out and the rest close up, in order", async () => {
    const { onSave } = setup({ quickActions: ["addDebt", "addExpense", "checkIn"] });
    await userEvent.selectOptions(slot("First action"), "");
    expect(onSave).toHaveBeenCalledWith({ quickActions: ["addExpense", "checkIn"] });
    expect(values()).toEqual(["addExpense", "checkIn", "", ""]);
  });

  test("Use the default actions saves null", async () => {
    const { onSave } = setup({ quickActions: [] });
    expect(values()).toEqual(["", "", "", ""]);
    await userEvent.click(screen.getByRole("button", { name: "Use the default actions" }));
    expect(onSave).toHaveBeenCalledWith({ quickActions: null });
    expect(values()).toEqual(["addExpense", "addAccount", "checkIn", ""]);
  });

  test("goes back and says so when the save fails", async () => {
    setup({
      quickActions: ["addDebt"],
      onSave: vi.fn().mockRejectedValue(new Error("failed")),
    });
    await userEvent.selectOptions(slot("Second action"), "addExpense");
    expect((await screen.findByRole("alert")).textContent).toBe(QUICK_ACTIONS_ERROR);
    expect(values()).toEqual(["addDebt", "", "", ""]);
    expect(toast).not.toHaveBeenCalled();
  });

  test("follows a new saved pick from the profile", () => {
    const { rerender, onSave } = setup({ quickActions: null });
    rerender(<QuickActionsSetting enabledPages={[]} quickActions={["checkIn"]} onSave={onSave} />);
    expect(values()).toEqual(["checkIn", "", "", ""]);
  });
});

describe("placeQuickAction", () => {
  test("puts a new action in the slot", () => {
    expect(placeQuickAction(["addExpense", "addAccount"], 1, "addDebt")).toEqual([
      "addExpense",
      "addDebt",
    ]);
  });

  test("an action already in another slot swaps with the one it replaces", () => {
    expect(placeQuickAction(["addExpense", "addAccount", "checkIn"], 0, "checkIn")).toEqual([
      "checkIn",
      "addAccount",
      "addExpense",
    ]);
  });

  test("moving an action into an empty slot leaves no gap", () => {
    expect(placeQuickAction(["addExpense", "addAccount"], 3, "addExpense")).toEqual([
      "addAccount",
      "addExpense",
    ]);
  });

  test("clearing a slot closes the gap; clearing an empty slot changes nothing", () => {
    expect(placeQuickAction(["addExpense", "addAccount", "checkIn"], 1, "")).toEqual([
      "addExpense",
      "checkIn",
    ]);
    expect(placeQuickAction(["addExpense"], 2, "")).toEqual(["addExpense"]);
  });
});

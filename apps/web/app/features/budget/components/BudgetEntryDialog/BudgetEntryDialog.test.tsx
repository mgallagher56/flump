import { BUDGET_FREQUENCIES } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { BudgetEntryDialog, EMPTY_ENTRY_VALUES } from "./BudgetEntryDialog";
import type { BudgetEntryDialogProps } from "./BudgetEntryDialog";

const setup = (over: Partial<BudgetEntryDialogProps> = {}) => {
  const props: BudgetEntryDialogProps = {
    mode: "add",
    initial: EMPTY_ENTRY_VALUES,
    categoryLabel: "Bills",
    isIncome: false,
    showContractDate: true,
    saving: false,
    onSave: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(<BudgetEntryDialog {...props} />);
  return props;
};

describe("<BudgetEntryDialog />", () => {
  it("keeps Save on, and names what is missing on press (RC-12)", () => {
    const { onSave } = setup();
    const save = screen.getByRole<HTMLButtonElement>("button", { name: "Save" });
    expect(save.disabled).toBe(false);
    expect(screen.queryByText("Enter a name")).toBeNull();
    fireEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Enter a name")).toBeDefined();
    expect(screen.getByText("Enter an amount")).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText(/Name/));
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Water bill" } });
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "45" } });
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Water bill", amount: 45, frequency: "monthly" }),
    );
  });

  it("stops a name at 64 characters", () => {
    setup();
    expect(screen.getByLabelText(/Name/).getAttribute("maxlength")).toBe("64");
  });

  it("hides the essential switch for income and the contract date outside bills", () => {
    setup({ isIncome: true, showContractDate: false, categoryLabel: "Income" });
    expect(screen.queryByLabelText("Essential spending")).toBeNull();
    expect(screen.queryByLabelText(/Contract end date/)).toBeNull();
  });

  it("starts from the entry being edited", () => {
    setup({
      mode: "edit",
      initial: { ...EMPTY_ENTRY_VALUES, name: "Broadband", amount: 30 },
    });
    expect(screen.getByText("Edit entry")).toBeDefined();
    expect((screen.getByLabelText(/Name/) as HTMLInputElement).value).toBe("Broadband");
  });

  it("renders one How often option per budget frequency", () => {
    setup();
    const frequency = screen.getByLabelText("How often");
    const options = Array.from(frequency.querySelectorAll("option"), (o) => o.value);
    expect(options).toHaveLength(BUDGET_FREQUENCIES.length);
  });

  it("applies and saves every How often option the select renders", async () => {
    const user = userEvent.setup();
    const { onSave } = setup({
      mode: "edit",
      initial: { ...EMPTY_ENTRY_VALUES, name: "Gym", amount: 20 },
    });
    const frequency = screen.getByLabelText<HTMLSelectElement>("How often");
    const options = Array.from(frequency.querySelectorAll("option"), (o) => o.value);
    // Starts on the first option, so each pick below is a change the handler sees.
    expect(frequency.value).toBe(options[0]);
    for (const value of [...options.slice(1), ...options.slice(0, 1)]) {
      await user.selectOptions(frequency, value);
      expect(frequency.value).toBe(value);
      await user.click(screen.getByRole("button", { name: "Save" }));
      expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ frequency: value }));
    }
    expect(onSave).toHaveBeenCalledTimes(options.length);
  });
});

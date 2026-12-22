import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BackendError, kindFromStatus } from "~/services/backend-error";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import type { BudgetEntry } from "~/types/budget";
import { ChildcareEntryDialog } from "./ChildcareEntryDialog";
import type { ChildcareEntryDialogProps } from "./ChildcareEntryDialog";

const nursery = (over: Partial<BudgetEntry> = {}): BudgetEntry => ({
  id: "n-1",
  userId: "u1",
  name: "Nursery",
  category: "expenses",
  amount: 0,
  frequency: "annual",
  isIncome: false,
  isPrimaryIncome: false,
  isEssential: false,
  notes: "Mondays",
  isDefault: false,
  createdAt: "",
  updatedAt: "",
  ...over,
});

const setup = (over: Partial<ChildcareEntryDialogProps> = {}) => {
  const props = {
    monthly: 401,
    entries: [],
    onAdd: vi.fn(async () => undefined),
    onUpdate: vi.fn(async () => undefined),
    onSaved: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(<ChildcareEntryDialog {...props} />);
  return props;
};
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

describe("<ChildcareEntryDialog />", () => {
  it("opens filled in, and saves only what the person then saves", async () => {
    const { onAdd, onUpdate, onSaved } = setup();
    expect(screen.getByText("Add to children")).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>(/Name/).value).toBe("Childcare or nursery");
    expect(screen.getByLabelText<HTMLInputElement>(/Amount/).value).toBe("401");
    expect(screen.getByLabelText<HTMLInputElement>("Essential spending").checked).toBe(true);
    expect(screen.getByText(/^This is the calculator's estimate for one child\./)).toBeDefined();
    expect(screen.queryByText(/already has/)).toBeNull();
    expect(onAdd).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "390" } });
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("children"));
    expect(onAdd).toHaveBeenCalledWith(
      {
        name: "Childcare or nursery",
        amount: 390,
        frequency: "monthly",
        isEssential: true,
        notes: null,
        category: "children",
        isIncome: false,
        isPrimaryIncome: false,
        ownership: "sole",
        sharePercent: null,
        isDefault: false,
      },
      { idempotencyKey: expect.any(String) },
    );
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("fills a childcare entry that has no amount yet, keeping the rest of it", async () => {
    const { onAdd, onUpdate, onSaved } = setup({ entries: [nursery()] });
    expect(screen.getByText("Edit entry")).toBeDefined();
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("expenses"));
    expect(onUpdate).toHaveBeenCalledWith("n-1", {
      name: "Nursery",
      amount: 401,
      frequency: "monthly",
      isEssential: false,
      notes: "Mondays",
    });
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("says what is there already when it adds beside it", () => {
    setup({ entries: [nursery({ amount: 3600 })] });
    expect(
      screen.getByText(/Your budget already has £300 a month for childcare\. Saving adds another/),
    ).toBeDefined();
  });

  it("keeps what was typed when the save fails, says so, and can be tried again", async () => {
    const onAdd = vi
      .fn<ChildcareEntryDialogProps["onAdd"]>(async () => undefined)
      .mockRejectedValueOnce(new Error("offline"));
    const { onSaved } = setup({ onAdd });
    save();
    expect((await screen.findByRole("alert")).textContent).toContain(
      "We could not add that entry. Nothing has changed. Try again.",
    );
    expect(screen.getByLabelText<HTMLInputElement>(/Amount/).value).toBe("401");
    expect(onSaved).not.toHaveBeenCalled();
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
    // The same key, so an add that landed but timed out is not made twice.
    const [first, second] = onAdd.mock.calls;
    expect(second).toEqual(first);
  });

  it("never replaces an amount saved elsewhere while it is open", async () => {
    const onUpdate = vi
      .fn<ChildcareEntryDialogProps["onUpdate"]>()
      .mockRejectedValue(new BackendError(kindFromStatus(412), "/budget-entries/n-1", 412));
    const onAdd = vi.fn<ChildcareEntryDialogProps["onAdd"]>(async () => undefined);
    const props = { monthly: 401, onAdd, onUpdate, onSaved: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<ChildcareEntryDialog {...props} entries={[nursery()]} />);
    save();
    expect((await screen.findByRole("alert")).textContent).toContain(CONFLICT_MESSAGE);
    rerender(
      <ChildcareEntryDialog
        {...props}
        entries={[nursery({ amount: 300, frequency: "monthly" })]}
      />,
    );
    expect(screen.getByText(/already has £300 a month/)).toBeDefined();
    save();
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });
});

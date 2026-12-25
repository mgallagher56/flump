import { BUDGET_PICKS } from "@flump/copy/budget";
import { PortfolioSnapshot } from "@flump/finance-engine";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { NavigationType } from "react-router";
import type { BlockerFunction, Location } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import type { BudgetEntry } from "~/types/budget";
import { LEAVE_STEPS_COPY } from "../LeaveBudgetStepsDialog/LeaveBudgetStepsDialog";
import { BudgetSetupWizard } from "./BudgetSetupWizard";

// The wizard asks before a route change while something is unsaved (useBlocker). These tests
// render it outside a data router, so the blocker is a stand-in each test can set.
interface StandInBlocker {
  state: "unblocked" | "blocked";
  reset?: () => void;
  proceed?: () => void;
  location?: Location;
}
type ShouldBlock = (args: Parameters<BlockerFunction>[0]) => boolean;
interface NavStandIn {
  blocker: StandInBlocker;
  shouldBlock: ShouldBlock | null;
  navigate: (to: string) => void;
}
const nav = vi.hoisted((): NavStandIn => ({
  blocker: { state: "unblocked" },
  shouldBlock: null,
  navigate: () => undefined,
}));
vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    ...actual,
    Link: (props: { children?: ReactNode }): ReactNode => props.children,
    useNavigate: () => (to: string) => nav.navigate(to),
    useBlocker: (fn: ShouldBlock) => {
      nav.shouldBlock = fn;
      return nav.blocker;
    },
  };
});

const mockEntries: Array<BudgetEntry> = [
  {
    id: "entry-1",
    userId: "user-1",
    category: "income",
    name: "Salary",
    amount: 3000,
    frequency: "monthly",
    isIncome: true,
    isPrimaryIncome: true,
    isEssential: true,
    notes: null,
    isDefault: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "entry-2",
    userId: "user-1",
    category: "housing",
    name: "Rent",
    amount: 1000,
    frequency: "monthly",
    isIncome: false,
    isPrimaryIncome: false,
    isEssential: true,
    notes: null,
    isDefault: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const goToIncome = () => {
  fireEvent.click(screen.getByRole("button", { name: /next/i }));
  fireEvent.click(screen.getByRole("button", { name: /next/i }));
};
const goToList = async () => {
  fireEvent.click(screen.getByRole("button", { name: /next/i }));
  await screen.findByRole("heading", { name: BUDGET_PICKS.title });
};
const tick = (...labels: Array<string>) => {
  for (const label of labels) {
    fireEvent.click(screen.getByRole("checkbox", { name: label }));
  }
};
const pressAdd = (count: number) =>
  fireEvent.click(screen.getByRole("button", { name: BUDGET_PICKS.add(count) }));
const SIX = [
  "Rent or mortgage",
  "Council tax",
  "Gas and electricity",
  "Water",
  "Broadband",
  "Groceries",
];

describe("BudgetSetupWizard: take-home from the profile (owner item 7)", () => {
  const props = {
    onAddEntry: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn(),
    onComplete: vi.fn(),
    onDeleteEntry: vi.fn().mockResolvedValue(undefined),
    onUpdateEntry: vi.fn().mockResolvedValue(undefined),
  };

  it("says the take-home is already in the budget, with no copy button", async () => {
    render(<BudgetSetupWizard {...props} entries={[mockEntries[1]]} monthlyTakeHome={2400} />);
    goToIncome();
    const note = await screen.findByTestId("wizard-linked-take-home");
    expect(note.textContent).toBe(
      "Your take-home pay of £2,400 a month is in your budget, worked out from your salary in Profile. If you add income entries of your own, you choose whether to keep it too.",
    );
    expect(screen.queryByRole("button", { name: /^Use / })).toBeNull();
  });

  it("says the take-home is not in the budget beside any income entry, whatever its name", async () => {
    // "Acme Ltd" £2,000: the person's own entry, so the take-home is neither added nor swapped in.
    const acme = {
      ...mockEntries[0],
      id: "acme",
      name: "Acme Ltd",
      amount: 2000,
    } as BudgetEntry;
    render(<BudgetSetupWizard {...props} entries={[acme]} monthlyTakeHome={2400} />);
    goToIncome();
    expect((await screen.findByTestId("wizard-linked-take-home")).textContent).toContain(
      "Your take-home pay of £2,400 from Profile is not in this budget yet.",
    );
  });

  it("reads the take-home in place of an entry the person chose to replace with it", async () => {
    const chosen = {
      ...mockEntries[0],
      amount: 0,
      linkKind: "take_home",
    } as BudgetEntry;
    render(<BudgetSetupWizard {...props} entries={[chosen]} monthlyTakeHome={2400} />);
    goToIncome();
    expect((await screen.findByTestId("wizard-linked-take-home")).textContent).toContain(
      "Your take-home pay of £2,400 a month is in your budget",
    );
  });

  it("counts an engine-added or linked take-home and housing line in the summary totals", async () => {
    // Take-home £2,400 from the profile and rent £950 saved. Entries: the "Rent" entry linked to
    // the saved rent (£0 stored) and Food £300; no income entry, so the take-home line is added.
    // Total income = 2,400. Total spending = 950 + 300 = 1,250. Left over = 2,400 - 1,250 = 1,150.
    const rent = {
      ...mockEntries[1],
      amount: 0,
      linkKind: "housing",
    } as BudgetEntry;
    const food = {
      ...mockEntries[1],
      id: "food",
      category: "expenses",
      name: "Food",
      amount: 300,
    } as BudgetEntry;
    render(
      <BudgetSetupWizard
        {...props}
        entries={[rent, food]}
        housingPayment={{ kind: "rent", monthly: 950, paymentEstimated: false }}
        mode="edit"
        monthlyTakeHome={2400}
      />,
    );
    for (const step of ["Income", "Housing", "Bills", "Expenses", "Savings"]) {
      await screen.findByRole("heading", { name: new RegExp(step, "i") });
      fireEvent.click(screen.getByRole("button", { name: /next/i }));
    }
    expect((await screen.findByText("Total income")).parentElement?.textContent).toContain(
      "£2,400",
    );
    expect(screen.getByText("Total spending").parentElement?.textContent).toContain("£1,250");
  });

  it("shows the summary totals as Not set while a linked entry's saved figure is not set", async () => {
    // The chosen pay entry stores £0; with no take-home its £0 is never counted.
    const chosen = {
      ...mockEntries[0],
      amount: 0,
      linkKind: "take_home",
    } as BudgetEntry;
    render(<BudgetSetupWizard {...props} entries={[chosen]} mode="edit" monthlyTakeHome={null} />);
    for (const step of ["Income", "Housing", "Bills", "Expenses", "Savings"]) {
      await screen.findByRole("heading", { name: new RegExp(step, "i") });
      fireEvent.click(screen.getByRole("button", { name: /next/i }));
    }
    const total = (await screen.findByText("Total income")).parentElement;
    expect(total?.textContent).toContain("Not set");
    expect(screen.queryByText("Short each month")).toBeNull();
  });

  it("starts a new savings entry as not essential (owner item 28)", async () => {
    render(
      <BudgetSetupWizard {...props} entries={mockEntries} mode="edit" monthlyTakeHome={2400} />,
    );
    for (const step of ["Income", "Housing", "Bills", "Expenses"]) {
      await screen.findByRole("heading", { name: new RegExp(step, "i") });
      fireEvent.click(screen.getByRole("button", { name: /next/i }));
    }
    const addSavings = await screen.findByText("Add savings entry");
    // Opening the add form brings it into view after the click: let that finish.
    await act(async () => fireEvent.click(addSavings));
    const essential = screen.getByRole("switch", {
      name: "Essential spending",
    });
    expect(essential instanceof HTMLInputElement && !essential.checked).toBe(true);
  });
});

const stepTo = async (target: string) => {
  for (const step of ["Income", "Housing", "Bills", "Expenses", "Savings"]) {
    await screen.findByRole("heading", { name: new RegExp(step, "i") });
    if (step === target) {
      return;
    }
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
  }
};

describe("BudgetSetupWizard: savings and debt lines linked to an account (audit slice 5)", () => {
  const props = {
    onAddEntry: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn(),
    onComplete: vi.fn(),
    onDeleteEntry: vi.fn().mockResolvedValue(undefined),
    onUpdateEntry: vi.fn().mockResolvedValue(undefined),
  };
  // A joint saver at 40% of £500 a month (£200 at the person's share) and a car loan at £180.
  const accounts = new PortfolioSnapshot([
    {
      id: "acc-saver",
      name: "Easy saver",
      type: "Saving",
      balance: 4000,
      monthlyContribution: 500,
      ownership: "joint",
      sharePercent: 40,
    },
    {
      id: "acc-loan",
      name: "Car loan",
      type: "Loan",
      balance: -6000,
      monthlyContribution: 180,
    },
    // No saved monthly saving: nothing to add.
    {
      id: "acc-pot",
      name: "Pot",
      type: "Saving",
      balance: 100,
      monthlyContribution: null,
    },
  ]);

  afterEach(() => vi.clearAllMocks());

  it("offers each savings account with a monthly saving as a linked line, at the person's share", async () => {
    render(
      <BudgetSetupWizard
        {...props}
        accounts={accounts}
        entries={mockEntries}
        mode="edit"
        monthlyTakeHome={null}
      />,
    );
    await stepTo("Savings");
    const offer = await screen.findByTestId("wizard-account-lines-savings");
    // 500 x 40% = 200. The pot has no saved amount, so it is not offered.
    expect(offer.textContent).toContain("Add Easy saver, £200 a month");
    expect(offer.textContent).not.toContain("Pot");
    fireEvent.click(screen.getByRole("button", { name: "Add Easy saver, £200 a month" }));
    await waitFor(() =>
      expect(props.onAddEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "savings",
          name: "Easy saver",
          amount: 0,
          isEssential: false,
          linkKind: "savings",
          linkAccountId: "acc-saver",
        }),
      ),
    );
  });

  it("cuts an account name over 64 characters to fit the line", async () => {
    const long = new PortfolioSnapshot([
      {
        id: "acc-long",
        name: "x".repeat(80),
        type: "Saving",
        balance: 10,
        monthlyContribution: 50,
      },
    ]);
    render(
      <BudgetSetupWizard
        {...props}
        accounts={long}
        entries={mockEntries}
        mode="edit"
        monthlyTakeHome={null}
      />,
    );
    await stepTo("Savings");
    fireEvent.click(await screen.findByRole("button", { name: /^Add x{80}, £50 a month$/ }));
    await waitFor(() =>
      expect(props.onAddEntry).toHaveBeenCalledWith(
        expect.objectContaining({ name: "x".repeat(64), linkAccountId: "acc-long" }),
      ),
    );
  });

  it("offers each card or loan with a monthly payment on the Bills step, as an essential debt line", async () => {
    render(
      <BudgetSetupWizard
        {...props}
        accounts={accounts}
        entries={mockEntries}
        mode="edit"
        monthlyTakeHome={null}
      />,
    );
    await stepTo("Bills");
    fireEvent.click(await screen.findByRole("button", { name: "Add Car loan, £180 a month" }));
    await waitFor(() =>
      expect(props.onAddEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "debt",
          isEssential: true,
          linkKind: "debt",
          linkAccountId: "acc-loan",
        }),
      ),
    );
  });

  it("shows a linked line's account figure, offers that account no more, and counts it once in the summary", async () => {
    // Salary £3,000 typed, rent £1,000 typed, and a savings line linked to the joint saver (£0
    // stored). Total spending = 1,000 + 200 = 1,200. Left over = 3,000 - 1,200 = 1,800.
    const linked = {
      ...mockEntries[1],
      id: "save",
      category: "savings",
      name: "Saving",
      amount: 0,
      isEssential: false,
      linkKind: "savings",
      linkAccountId: "acc-saver",
    } as BudgetEntry;
    render(
      <BudgetSetupWizard
        {...props}
        accounts={accounts}
        entries={[...mockEntries, linked]}
        mode="edit"
        monthlyTakeHome={null}
      />,
    );
    await stepTo("Savings");
    expect(screen.queryByLabelText("Amount for Saving")).toBeNull();
    expect(screen.getByText("From Easy saver")).toBeDefined();
    expect(screen.queryByTestId("wizard-account-lines-savings")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    expect((await screen.findByText("Total spending")).parentElement?.textContent).toContain(
      "£1,200",
    );
    expect(screen.getByText("Left over each month").parentElement?.textContent).toContain("£1,800");
  });
});

const renderAdd = (entries: Array<BudgetEntry>) => {
  const handlers = {
    onAddEntry: vi.fn().mockResolvedValue(undefined),
    onUpdateEntry: vi.fn().mockResolvedValue(undefined),
    onDeleteEntry: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn(),
    onComplete: vi.fn(),
  };
  render(<BudgetSetupWizard entries={entries} mode="add" monthlyTakeHome={2500} {...handlers} />);
  return handlers;
};

const savedEntry = (name: string, category: string) => ({
  id: `s-${name}`,
  userId: "u",
  name,
  category,
  amount: 0,
  frequency: "monthly" as const,
  isIncome: false,
  isPrimaryIncome: false,
  isEssential: true,
  isDefault: true,
  notes: null,
  createdAt: "2026-11-15",
  updatedAt: "2026-11-15",
});

/** What onboarding saved for a renter: take-home, rent and a lump of other spending. */
const seeded = () => [
  {
    ...savedEntry("Monthly Take-Home Income", "income"),
    amount: 2500,
    isIncome: true,
  },
  { ...savedEntry("Rent Payment", "housing"), amount: 900 },
  { ...savedEntry("General living and outgoings", "living"), amount: 400 },
];

describe("BudgetSetupWizard", () => {
  it("renders the welcome step and advances to income step", async () => {
    const onUpdateEntry = vi.fn().mockResolvedValue(undefined);
    const onAddEntry = vi.fn().mockResolvedValue(undefined);
    const onDeleteEntry = vi.fn().mockResolvedValue(undefined);
    const onComplete = vi.fn();
    const onCancel = vi.fn();

    render(
      <BudgetSetupWizard
        entries={mockEntries}
        monthlyTakeHome={3000}
        onAddEntry={onAddEntry}
        onCancel={onCancel}
        onComplete={onComplete}
        onDeleteEntry={onDeleteEntry}
        onUpdateEntry={onUpdateEntry}
      />,
    );

    expect(screen.getByText("Set up your budget")).toBeDefined();

    await goToList();
    // Nothing ticked: Next goes on and adds nothing.
    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    expect(await screen.findByText("Salary")).toBeDefined();
    expect(screen.getByText("Add income entry")).toBeDefined();
    expect(onAddEntry).not.toHaveBeenCalled();
  });

  it("edit mode starts at Income with the saved entries, with no welcome or example figures", async () => {
    const onCancel = vi.fn();
    const onComplete = vi.fn();
    render(
      <BudgetSetupWizard
        entries={mockEntries}
        mode="edit"
        monthlyTakeHome={3000}
        onAddEntry={vi.fn().mockResolvedValue(undefined)}
        onCancel={onCancel}
        onComplete={onComplete}
        onDeleteEntry={vi.fn().mockResolvedValue(undefined)}
        onUpdateEntry={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByText("Edit your budget")).toBeDefined();
    expect(screen.getByText("Step 1 of 6")).toBeDefined();
    expect(screen.queryByText("Set up your budget")).toBeNull();
    expect(screen.queryByText("Costs")).toBeNull();
    expect(screen.getByRole("heading", { name: "Income" })).toBeDefined();
    expect(screen.getByText("Salary")).toBeDefined();

    // Back from the first step cancels, it never reaches the welcome or example figures.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole("button", { name: /next/i }));
      await screen.findByText(`Step ${i + 2} of 6`);
    }
    fireEvent.click(screen.getByRole("button", { name: "Finish editing" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("allows removing an item", async () => {
    const onUpdateEntry = vi.fn().mockResolvedValue(undefined);
    const onAddEntry = vi.fn().mockResolvedValue(undefined);
    const onDeleteEntry = vi.fn().mockResolvedValue(undefined);
    const onComplete = vi.fn();
    const onCancel = vi.fn();

    render(
      <BudgetSetupWizard
        entries={mockEntries}
        monthlyTakeHome={3000}
        onAddEntry={onAddEntry}
        onCancel={onCancel}
        onComplete={onComplete}
        onDeleteEntry={onDeleteEntry}
        onUpdateEntry={onUpdateEntry}
      />,
    );

    goToIncome();
    await screen.findByText("Salary");

    // Click the delete button for Salary
    const confirmSpy = vi.fn();
    vi.stubGlobal("confirm", confirmSpy);
    const deleteButton = screen.getByTitle("Remove Salary");
    fireEvent.click(deleteButton);

    // Asks first: nothing is deleted until confirmed
    expect(screen.getByRole("alertdialog", { name: "Delete Salary?" })).toBeDefined();
    expect(onDeleteEntry).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete entry" }));

    await waitFor(() => {
      expect(onDeleteEntry).toHaveBeenCalledWith("entry-1");
    });
    expect(onDeleteEntry).toHaveBeenCalledTimes(1);
  });

  it("cancelling the remove confirm does not delete", async () => {
    const onDeleteEntry = vi.fn().mockResolvedValue(undefined);
    render(
      <BudgetSetupWizard
        entries={mockEntries}
        monthlyTakeHome={3000}
        onAddEntry={vi.fn()}
        onCancel={vi.fn()}
        onComplete={vi.fn()}
        onDeleteEntry={onDeleteEntry}
        onUpdateEntry={vi.fn()}
      />,
    );
    goToIncome();
    await screen.findByText("Salary");
    fireEvent.click(screen.getByTitle("Remove Salary"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onDeleteEntry).not.toHaveBeenCalled();
  });

  it("allows adding a new item", async () => {
    const onUpdateEntry = vi.fn().mockResolvedValue(undefined);
    const onAddEntry = vi.fn().mockResolvedValue(undefined);
    const onDeleteEntry = vi.fn().mockResolvedValue(undefined);
    const onComplete = vi.fn();
    const onCancel = vi.fn();

    render(
      <BudgetSetupWizard
        entries={mockEntries}
        monthlyTakeHome={3000}
        onAddEntry={onAddEntry}
        onCancel={onCancel}
        onComplete={onComplete}
        onDeleteEntry={onDeleteEntry}
        onUpdateEntry={onUpdateEntry}
      />,
    );

    goToIncome();
    await screen.findByText("Salary");

    // Click Add entry button
    fireEvent.click(screen.getByText("Add income entry"));

    // Fill in new item form
    const nameInput = screen.getByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Freelance" } });

    const amountInput = screen.getByLabelText("Amount a month");
    fireEvent.change(amountInput, { target: { value: "500" } });

    // Submit
    fireEvent.click(screen.getByRole("button", { name: "Add entry" }));

    await waitFor(() => {
      expect(onAddEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "income",
          name: "Freelance",
          amount: 500,
          isIncome: true,
        }),
      );
    });
  });

  // The add sends what was typed when it was pressed and then clears the form, so the form is
  // locked while it saves: a change made then was lost, and Enter pressed again added it twice.
  it("locks the add form while it saves, and Enter then adds nothing more", async () => {
    let finish: (() => void) | undefined;
    const onAddEntry = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(
      <BudgetSetupWizard
        entries={mockEntries}
        mode="edit"
        monthlyTakeHome={null}
        onAddEntry={onAddEntry}
        onCancel={vi.fn()}
        onComplete={vi.fn()}
        onDeleteEntry={vi.fn().mockResolvedValue(undefined)}
        onUpdateEntry={vi.fn().mockResolvedValue(undefined)}
      />,
    );
    await stepTo("Expenses");
    fireEvent.click(screen.getByText("Add expenses entry"));
    const nameInput = screen.getByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Swimming" } });
    const essential = screen.getByRole("switch");
    expect(essential).toHaveProperty("checked", false);
    fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
    await waitFor(() => expect(onAddEntry).toHaveBeenCalledTimes(1));
    expect(nameInput).toHaveProperty("readOnly", true);
    expect(screen.getByLabelText("Amount a month")).toHaveProperty("readOnly", true);
    expect(essential).toHaveProperty("disabled", true);
    fireEvent.keyDown(nameInput, { key: "Enter" });
    expect(onAddEntry).toHaveBeenCalledTimes(1);
    // Escape no longer clears it part way through the save.
    fireEvent.keyDown(nameInput, { key: "Escape" });
    expect(nameInput).toHaveProperty("value", "Swimming");
    expect(onAddEntry).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Swimming", isEssential: false }),
    );
    finish?.();
    await waitFor(() => expect(screen.queryByLabelText("Name")).toBeNull());
  });

  it("adds only what is ticked, at £0, and goes on to the amounts", async () => {
    const onAddEntry = vi.fn().mockResolvedValue(undefined);
    render(
      <BudgetSetupWizard
        entries={[]}
        monthlyTakeHome={2500}
        onAddEntry={onAddEntry}
        onCancel={vi.fn()}
        onComplete={vi.fn()}
        onDeleteEntry={vi.fn()}
        onUpdateEntry={vi.fn()}
      />,
    );
    await goToList();
    for (const box of screen.getAllByRole("checkbox")) {
      expect(box).toHaveProperty("checked", false);
    }
    tick("Council tax", "Car insurance");
    pressAdd(2);
    await screen.findByRole("heading", { level: 2, name: "Income" });
    expect(onAddEntry.mock.calls.map(([e]) => [e.name, e.amount, e.frequency])).toEqual([
      ["Council Tax", 0, "monthly"],
      ["Car insurance", 0, "annual"],
    ]);
  });

  it("keeps the ticks and the step when an add fails, then adds only what is missing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const onAddEntry = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined);
    const props = {
      monthlyTakeHome: 2500,
      onAddEntry,
      onCancel: vi.fn(),
      onComplete: vi.fn(),
      onDeleteEntry: vi.fn(),
      onUpdateEntry: vi.fn(),
    };
    const { rerender } = render(<BudgetSetupWizard entries={[]} {...props} />);
    await goToList();
    tick("Council tax", "Water");
    pressAdd(2);
    await waitFor(() => expect(onAddEntry).toHaveBeenCalledTimes(2));
    rerender(<BudgetSetupWizard entries={[savedEntry("Council Tax", "bills")]} {...props} />);
    const again = await screen.findByRole("button", { name: BUDGET_PICKS.add(1) });
    await waitFor(() => expect(again).toHaveProperty("disabled", false));
    expect(screen.getByText(BUDGET_PICKS.addFailed)).toBeDefined();
    expect(screen.getByRole("checkbox", { name: "Water" })).toHaveProperty("checked", true);
    fireEvent.click(again);
    await screen.findByRole("heading", { level: 2, name: "Income" });
    expect(onAddEntry.mock.calls.map(([e]) => String(e.name))).toEqual([
      "Council Tax",
      "Water",
      "Water",
    ]);
    // The one tried again keeps its key, so a lost answer never saves it twice.
    const keys = onAddEntry.mock.calls.map(([, options]) => String(options.idempotencyKey));
    expect(keys[1]).toBe(keys[2]);
    expect(keys[0]).not.toBe(keys[1]);
  });

  // Audit slice 5, the housing line: with a housing payment saved, the common "Rent or mortgage"
  // item is added linked to it, storing no amount, in place of a £0 copy to retype.
  it("adds the common housing item linked to the saved housing payment", async () => {
    const onAddEntry = vi.fn().mockResolvedValue(undefined);
    render(
      <BudgetSetupWizard
        entries={[]}
        housingPayment={{ kind: "rent", monthly: 950, paymentEstimated: false }}
        monthlyTakeHome={2500}
        onAddEntry={onAddEntry}
        onCancel={vi.fn()}
        onComplete={vi.fn()}
        onDeleteEntry={vi.fn()}
        onUpdateEntry={vi.fn()}
      />,
    );
    await goToList();
    tick("Rent or mortgage");
    pressAdd(1);
    await waitFor(() =>
      expect(onAddEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "housing",
          name: "Rent",
          amount: 0,
          linkKind: "housing",
        }),
        expect.objectContaining({ quiet: true }),
      ),
    );
    expect(onAddEntry).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: "Rent / Mortgage" }),
      expect.anything(),
    );
  });

  it("shows a cost the budget already has as ticked, and never adds it again", async () => {
    const onAddEntry = vi.fn().mockResolvedValue(undefined);
    render(
      <BudgetSetupWizard
        entries={[savedEntry("Rent", "housing"), savedEntry("Phone and broadband", "bills")]}
        monthlyTakeHome={2500}
        onAddEntry={onAddEntry}
        onCancel={vi.fn()}
        onComplete={vi.fn()}
        onDeleteEntry={vi.fn()}
        onUpdateEntry={vi.fn()}
      />,
    );
    await goToList();
    for (const name of ["Rent or mortgage", "Broadband"]) {
      const box = screen.getByRole("checkbox", { name });
      expect(box).toHaveProperty("checked", true);
      expect(box).toHaveProperty("disabled", true);
    }
    fireEvent.click(screen.getByRole("button", { name: "Select all in Home" }));
    pressAdd(1);
    await screen.findByRole("heading", { level: 2, name: "Income" });
    expect(onAddEntry.mock.calls.map(([e]) => String(e.name))).toEqual(["Home insurance"]);
  });

  it("outside the UK, neither names nor adds council tax", async () => {
    const onAddEntry = vi.fn().mockResolvedValue(undefined);
    render(
      <BudgetSetupWizard
        entries={[]}
        monthlyTakeHome={2500}
        onAddEntry={onAddEntry}
        onCancel={vi.fn()}
        onComplete={vi.fn()}
        onDeleteEntry={vi.fn()}
        onUpdateEntry={vi.fn()}
      />,
      { wrapper: OutsideUk },
    );
    await goToList();
    expect(screen.queryByRole("checkbox", { name: /council tax|TV licence|MOT/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Select all in Bills" }));
    pressAdd(5);
    await screen.findByRole("heading", { level: 2, name: "Income" });
    expect(onAddEntry).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: "Council Tax" }),
      expect.anything(),
    );
    await stepTo("Bills");
    expect(screen.getByText("Energy, water, insurance, broadband and phone.")).toBeDefined();
  });

  it("a double click adds each common entry once", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const onAddEntry = vi.fn().mockImplementation(() => gate);
    render(
      <BudgetSetupWizard
        entries={[]}
        monthlyTakeHome={2500}
        onAddEntry={onAddEntry}
        onCancel={vi.fn()}
        onComplete={vi.fn()}
        onDeleteEntry={vi.fn()}
        onUpdateEntry={vi.fn()}
      />,
    );
    await goToList();
    tick(...SIX);
    const button = screen.getByRole("button", { name: BUDGET_PICKS.add(6) });
    fireEvent.click(button);
    fireEvent.click(button);
    release();
    await waitFor(() => expect(onAddEntry).toHaveBeenCalledTimes(6));
    await new Promise((r) => {
      setTimeout(r, 50);
    });
    expect(onAddEntry).toHaveBeenCalledTimes(6);
  });

  describe('"add" mode (a budget that already has entries, such as the onboarding seed rows)', () => {
    it("starts at the list, with no welcome, and says saved entries stay", () => {
      const { onCancel } = renderAdd(seeded());
      expect(screen.getByRole("heading", { name: BUDGET_PICKS.title })).toBeDefined();
      expect(screen.getByText("Add common budget items")).toBeDefined();
      expect(screen.getByText(/Your saved entries stay as they are/)).toBeDefined();
      expect(screen.queryByText("Set up your budget")).toBeNull();
      expect(screen.getByText("Step 1 of 7")).toBeDefined();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("adds what is ticked beside the onboarding rows, and changes no saved entry", async () => {
      const handlers = renderAdd(seeded());
      expect(screen.getByRole("checkbox", { name: "Rent or mortgage" })).toHaveProperty(
        "disabled",
        true,
      );
      tick("Council tax", "Groceries");
      pressAdd(2);
      expect(await screen.findByText("Monthly Take-Home Income")).toBeDefined();
      expect(handlers.onAddEntry.mock.calls.map(([e]) => String(e.name))).toEqual([
        "Council Tax",
        "Groceries",
      ]);
      expect(handlers.onUpdateEntry).not.toHaveBeenCalled();
      expect(handlers.onDeleteEntry).not.toHaveBeenCalled();
    });

    it("Next goes on without adding anything or changing a saved entry", async () => {
      const handlers = renderAdd(seeded());
      fireEvent.click(screen.getByRole("button", { name: /next/i }));
      expect(await screen.findByText("Monthly Take-Home Income")).toBeDefined();
      expect(handlers.onAddEntry).not.toHaveBeenCalled();
      expect(handlers.onUpdateEntry).not.toHaveBeenCalled();
    });

    it("ends with Done on the last step", async () => {
      const handlers = renderAdd(seeded());
      for (let i = 0; i < 6; i++) {
        fireEvent.click(screen.getByRole("button", { name: /next/i }));
        await screen.findByText(`Step ${i + 2} of 7`);
      }
      expect(screen.queryByRole("button", { name: "Finish editing" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(handlers.onComplete).toHaveBeenCalledTimes(1);
    });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BudgetSetupWizard: a refused take-home (2027/28)", () => {
  const props = {
    onAddEntry: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn(),
    onComplete: vi.fn(),
    onDeleteEntry: vi.fn().mockResolvedValue(undefined),
    onUpdateEntry: vi.fn().mockResolvedValue(undefined),
  };

  it("shows the refusal line on the income step when there is no take-home", async () => {
    render(
      <BudgetSetupWizard
        {...props}
        entries={[]}
        monthlyTakeHome={null}
        takeHomeNotice="Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year."
      />,
    );
    goToIncome();
    expect((await screen.findByTestId("wizard-take-home-notice")).textContent).toBe(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    // The step still works: income entries can be added.
    expect(
      screen.getByText("No income yet. Add your salary or other earnings below."),
    ).toBeDefined();
  });
});

// Helpers for the leaving tests below.
const routeAt = (pathname: string, search = ""): Location => ({
  pathname,
  search,
  hash: "",
  state: null,
  key: pathname,
});

const renderWizard = (over: { onUpdateEntry?: () => Promise<void> } = {}) => {
  const props = {
    onAddEntry: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn(),
    onComplete: vi.fn(),
    onDeleteEntry: vi.fn().mockResolvedValue(undefined),
    onUpdateEntry: vi.fn(over.onUpdateEntry ?? (() => Promise.resolve())),
  };
  render(<BudgetSetupWizard {...props} entries={mockEntries} monthlyTakeHome={null} />);
  return props;
};

const typeSalary = async (value: string) => {
  goToIncome();
  const input = await screen.findByLabelText("Amount for Salary");
  fireEvent.change(input, { target: { value } });
};

const backToBudget = () => fireEvent.click(screen.getByTestId("wizard-back-to-budget"));

const blockedAt = (pathname: string) => {
  const reset = vi.fn();
  const proceed = vi.fn();
  const navigate = vi.fn();
  nav.blocker = {
    state: "blocked",
    reset,
    proceed,
    location: routeAt(pathname),
  };
  nav.navigate = navigate;
  return { reset, proceed, navigate };
};

describe("BudgetSetupWizard: leaving part way (owner card, 10 December 2026: ask before leaving)", () => {
  afterEach(() => {
    nav.blocker = { state: "unblocked" };
    nav.shouldBlock = null;
    nav.navigate = () => undefined;
  });

  it("leaves at once from any step when nothing is typed", async () => {
    const props = renderWizard();
    goToIncome();
    await screen.findByText("Salary");
    backToBudget();
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks first when something is ticked, and Stay keeps the ticks", async () => {
    const props = renderWizard();
    await goToList();
    tick("Water");
    backToBudget();
    expect(screen.getByRole("dialog").textContent).toContain(BUDGET_PICKS.leaveTitle);
    fireEvent.click(screen.getByTestId("leave-steps-stay"));
    expect(props.onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "Water" })).toHaveProperty("checked", true);
    backToBudget();
    fireEvent.click(screen.getByRole("button", { name: BUDGET_PICKS.leave }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onAddEntry).not.toHaveBeenCalled();
  });

  it("Add and leave adds what is ticked, then leaves", async () => {
    const props = renderWizard();
    await goToList();
    tick("Water");
    backToBudget();
    fireEvent.click(screen.getByRole("button", { name: BUDGET_PICKS.addAndLeave }));
    await waitFor(() => expect(props.onCancel).toHaveBeenCalledTimes(1));
    expect(props.onAddEntry.mock.calls.map(([e]) => String(e.name))).toEqual(["Water"]);
  });

  it("a failed Add and leave stays, says so and keeps the tick", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const props = renderWizard();
    props.onAddEntry.mockRejectedValue(new Error("offline"));
    await goToList();
    tick("Water");
    backToBudget();
    fireEvent.click(screen.getByRole("button", { name: BUDGET_PICKS.addAndLeave }));
    expect(await screen.findByText(BUDGET_PICKS.addFailed)).toBeDefined();
    expect(props.onCancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("leave-steps-stay"));
    expect(screen.getByRole("checkbox", { name: "Water" })).toHaveProperty("checked", true);
  });

  it("holds the way out while ticked costs are being added, so a failure is seen", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let fail: (() => void) | undefined;
    const props = renderWizard();
    props.onAddEntry.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          fail = () => reject(new Error("offline"));
        }),
    );
    await goToList();
    tick("Water");
    pressAdd(1);
    await waitFor(() => expect(props.onAddEntry).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("checkbox", { name: "Fuel" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Back" })).toHaveProperty("disabled", true);
    expect(screen.getByTestId("wizard-back-to-budget")).toHaveProperty("disabled", true);
    await act(async () => fail?.());
    expect(screen.getByText(BUDGET_PICKS.addFailed)).toBeDefined();
    expect(screen.getByTestId("wizard-back-to-budget")).toHaveProperty("disabled", false);
  });

  it.each([
    ["goes on once they are in", true],
    ["stays and says so when one is not added", false],
  ])("a menu link part way through an add waits for the costs, then %s", async (_, saves) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let answer: (() => void) | undefined;
    const navigate = vi.fn();
    nav.navigate = navigate;
    const props = renderWizard();
    props.onAddEntry.mockImplementationOnce(
      () =>
        new Promise<void>((resolve, reject) => {
          answer = saves ? resolve : () => reject(new Error("offline"));
        }),
    );
    await goToList();
    tick("Water", "Broadband");
    nav.blocker = { state: "blocked", reset: vi.fn(), location: routeAt("/app/accounts") };
    nav.shouldBlock = null;
    const button = screen.getByRole("button", { name: BUDGET_PICKS.add(2) });
    act(() => {
      fireEvent.click(button);
    });
    expect(
      nav.shouldBlock?.({
        currentLocation: routeAt("/app/budget"),
        nextLocation: routeAt("/app/accounts"),
        historyAction: NavigationType.Push,
      }),
    ).toBe(true);
    nav.blocker = { state: "unblocked" };
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    await act(async () => answer?.());
    if (saves) {
      await waitFor(() => expect(navigate).toHaveBeenCalledWith("/app/accounts"));
      expect(props.onAddEntry).toHaveBeenCalledTimes(2);
    } else {
      const dialog = await screen.findByRole("dialog");
      expect(dialog.textContent).toContain(BUDGET_PICKS.leaveTitle);
      expect(dialog.textContent).toContain(BUDGET_PICKS.addFailed);
      // Staying forgets where they were going: a later add that works goes nowhere.
      fireEvent.click(screen.getByTestId("leave-steps-stay"));
      pressAdd(2);
      await waitFor(() => expect(props.onAddEntry).toHaveBeenCalledTimes(3));
      await act(async () => undefined);
      expect(navigate).not.toHaveBeenCalled();
    }
  });

  it("adds what is typed but not put on the list, with the ticks", async () => {
    const props = renderWizard();
    await goToList();
    tick("Water");
    fireEvent.click(screen.getByRole("button", { name: BUDGET_PICKS.own }));
    const field = screen.getByLabelText(BUDGET_PICKS.ownLabel);
    fireEvent.change(field, { target: { value: "Cello hire" } });
    pressAdd(2);
    await waitFor(() =>
      expect(props.onAddEntry.mock.calls.map(([e]) => String(e.name))).toEqual([
        "Water",
        "Cello hire",
      ]),
    );
  });

  it("a cost typed that the budget already has is forgotten once they go on", async () => {
    renderWizard();
    await goToList();
    fireEvent.click(screen.getByRole("button", { name: BUDGET_PICKS.own }));
    const field = screen.getByLabelText(BUDGET_PICKS.ownLabel);
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: "Rent" } });
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));
    await screen.findByRole("heading", { name: BUDGET_PICKS.title });
    expect(screen.queryByLabelText(BUDGET_PICKS.ownLabel)).toBeNull();
  });

  it("typed text comes back with the list, without taking the focus", async () => {
    renderWizard();
    await goToList();
    fireEvent.click(screen.getByRole("button", { name: BUDGET_PICKS.own }));
    const field = screen.getByLabelText(BUDGET_PICKS.ownLabel);
    fireEvent.change(field, { target: { value: "Cello hire" } });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await goToList();
    const again = screen.getByLabelText(BUDGET_PICKS.ownLabel);
    expect(again).toHaveProperty("value", "Cello hire");
    expect(document.activeElement).not.toBe(again);
  });

  it("a menu link met once everything is saved is followed, with no question", async () => {
    const { reset, navigate } = blockedAt("/app/accounts");
    navigate.mockImplementation(() => {
      nav.blocker = { state: "unblocked" };
    });
    renderWizard();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(navigate).toHaveBeenCalledWith("/app/accounts");
    expect(reset).toHaveBeenCalled();
  });

  it.each([
    ["then goes", true],
    ["then says so when one is not added", false],
  ])(
    "leaving without saving what is typed waits for the costs on their way, %s",
    async (_, saves) => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      let answer: (() => void) | undefined;
      const navigate = vi.fn();
      nav.navigate = navigate;
      const props = renderWizard();
      props.onAddEntry.mockImplementationOnce(
        () =>
          new Promise<void>((resolve, reject) => {
            answer = saves ? resolve : () => reject(new Error("offline"));
          }),
      );
      await typeSalary("3200");
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      tick("Water");
      nav.blocker = { state: "blocked", reset: vi.fn(), location: routeAt("/app/accounts") };
      pressAdd(1);
      nav.blocker = { state: "unblocked" };
      fireEvent.click(await screen.findByRole("button", { name: LEAVE_STEPS_COPY.discard }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
      await act(async () => answer?.());
      if (saves) {
        expect(navigate).toHaveBeenCalledWith("/app/accounts");
      } else {
        expect(screen.getByRole("dialog").textContent).toContain(BUDGET_PICKS.addFailed);
        expect(navigate).not.toHaveBeenCalled();
      }
      expect(props.onUpdateEntry).not.toHaveBeenCalled();
    },
  );

  it("a cost that fails while the question is open is asked about before leaving", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let fail: (() => void) | undefined;
    const navigate = vi.fn();
    nav.navigate = navigate;
    const props = renderWizard();
    props.onAddEntry.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          fail = () => reject(new Error("offline"));
        }),
    );
    await typeSalary("3200");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    tick("Water");
    nav.blocker = { state: "blocked", reset: vi.fn(), location: routeAt("/app/accounts") };
    pressAdd(1);
    nav.blocker = { state: "unblocked" };
    await screen.findByRole("dialog");
    await act(async () => fail?.());
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.discard }));
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog").textContent).toContain(BUDGET_PICKS.addFailed);
    fireEvent.click(screen.getByRole("button", { name: BUDGET_PICKS.leave }));
    expect(navigate).toHaveBeenCalledWith("/app/accounts");
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(props.onUpdateEntry).not.toHaveBeenCalled();
  });

  it("asks about the ticks alone once what was typed is saved but a cost is not", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const props = renderWizard();
    props.onAddEntry.mockRejectedValueOnce(new Error("offline"));
    await typeSalary("3200");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    tick("Water");
    backToBudget();
    fireEvent.click(await screen.findByRole("button", { name: LEAVE_STEPS_COPY.save }));
    await waitFor(() =>
      expect(screen.getByRole("dialog").textContent).toContain(BUDGET_PICKS.addFailed),
    );
    expect(screen.getByRole("dialog").textContent).toContain(BUDGET_PICKS.leaveTitle);
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it("sends a new key when a saved cost is deleted and added again", async () => {
    const props = renderWizard();
    const addWater = async (times: number) => {
      tick("Water");
      pressAdd(1);
      await waitFor(() => expect(props.onAddEntry).toHaveBeenCalledTimes(times));
    };
    await goToList();
    await addWater(1);
    // The stand-in page never lists it as saved, as after a delete.
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));
    await screen.findByRole("heading", { name: BUDGET_PICKS.title });
    await addWater(2);
    const keys = props.onAddEntry.mock.calls.map(([, options]) => String(options.idempotencyKey));
    expect(keys[0]).not.toBe(keys[1]);
  });

  it("Save and leave by a menu link part way through an add never adds a cost twice", async () => {
    const answers: Array<() => void> = [];
    const later = () =>
      new Promise<void>((resolve) => {
        answers.push(resolve);
      });
    const navigate = vi.fn();
    nav.navigate = navigate;
    const props = renderWizard({ onUpdateEntry: later });
    props.onAddEntry.mockImplementationOnce(later);
    await typeSalary("3200");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    tick("Water", "Broadband");
    nav.blocker = { state: "blocked", reset: vi.fn(), location: routeAt("/app/accounts") };
    pressAdd(2);
    nav.blocker = { state: "unblocked" };
    fireEvent.click(await screen.findByRole("button", { name: LEAVE_STEPS_COPY.save }));
    await waitFor(() => expect(props.onUpdateEntry).toHaveBeenCalledTimes(1));
    // The add finishes first, then the typed change is saved.
    await act(async () => answers[0]?.());
    await act(async () => answers[1]?.());
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/app/accounts"));
    expect(props.onAddEntry.mock.calls.map(([e]) => String(e.name))).toEqual([
      "Water",
      "Broadband",
    ]);
  });

  it("asks about what is typed, not the ticks, when both are unsaved", async () => {
    const props = renderWizard();
    await typeSalary("3200");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    tick("Water");
    backToBudget();
    expect(screen.getByRole("dialog").textContent).toContain(LEAVE_STEPS_COPY.title);
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.save }));
    await waitFor(() => expect(props.onCancel).toHaveBeenCalledTimes(1));
    expect(props.onUpdateEntry).toHaveBeenCalledTimes(1);
    expect(props.onAddEntry).toHaveBeenCalledTimes(1);
  });

  it("asks first when an amount is typed, and Stay keeps it", async () => {
    const props = renderWizard();
    await typeSalary("3200");
    backToBudget();
    expect(screen.getByRole("dialog").textContent).toContain(LEAVE_STEPS_COPY.title);
    fireEvent.click(screen.getByTestId("leave-steps-stay"));
    expect(props.onCancel).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>("Amount for Salary").value).toContain("3,200");
  });

  it("Leave without saving leaves and saves nothing", async () => {
    const props = renderWizard();
    await typeSalary("3200");
    backToBudget();
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.discard }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onUpdateEntry).not.toHaveBeenCalled();
  });

  it("Save and leave saves the typed amount, then leaves", async () => {
    const props = renderWizard();
    await typeSalary("3200");
    backToBudget();
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.save }));
    await waitFor(() => expect(props.onCancel).toHaveBeenCalledTimes(1));
    expect(props.onUpdateEntry).toHaveBeenCalledWith(
      "entry-1",
      expect.objectContaining({ amount: 3200 }),
    );
  });

  it("Save and leave that fails stays, says so, and does not leave", async () => {
    const props = renderWizard({
      onUpdateEntry: () => Promise.reject(new Error("offline")),
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await typeSalary("3200");
    backToBudget();
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.save }));
    expect(await screen.findByText(LEAVE_STEPS_COPY.failed)).not.toBeNull();
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it("Save and leave adds a new entry that has a name typed", async () => {
    const props = renderWizard();
    goToIncome();
    fireEvent.click(await screen.findByText("Add income entry"));
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Freelance" },
    });
    backToBudget();
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.save }));
    await waitFor(() => expect(props.onCancel).toHaveBeenCalledTimes(1));
    expect(props.onAddEntry).toHaveBeenCalledWith(
      expect.objectContaining({ category: "income", name: "Freelance" }),
    );
  });

  it("an amount with no name in the add form is not asked about", async () => {
    const props = renderWizard();
    goToIncome();
    fireEvent.click(await screen.findByText("Add income entry"));
    fireEvent.change(screen.getByLabelText("Amount a month"), {
      target: { value: "500" },
    });
    backToBudget();
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  it("blocks a route change only while something is unsaved", async () => {
    renderWizard();
    goToIncome();
    await screen.findByText("Salary");
    const away = {
      currentLocation: routeAt("/app/budget"),
      historyAction: NavigationType.Push,
    };
    expect(nav.shouldBlock?.({ ...away, nextLocation: routeAt("/app/accounts") })).toBe(false);
    fireEvent.change(screen.getByLabelText("Amount for Salary"), {
      target: { value: "3200" },
    });
    expect(nav.shouldBlock?.({ ...away, nextLocation: routeAt("/app/accounts") })).toBe(true);
    expect(
      nav.shouldBlock?.({
        ...away,
        nextLocation: routeAt("/app/budget", "?x=1"),
      }),
    ).toBe(true);
    // A change to the hash alone keeps the person on the page.
    expect(nav.shouldBlock?.({ ...away, nextLocation: routeAt("/app/budget") })).toBe(false);
  });

  it("a blocked menu link asks, frees the blocker at once, and Stay goes nowhere", async () => {
    const props = renderWizard();
    goToIncome();
    const input = await screen.findByLabelText("Amount for Salary");
    const { reset, proceed, navigate } = blockedAt("/app/accounts");
    fireEvent.change(input, { target: { value: "3200" } });
    expect(screen.getByRole("dialog").textContent).toContain(LEAVE_STEPS_COPY.title);
    // Not held while the dialog shows: a save's revalidation would unblock it under us.
    expect(reset).toHaveBeenCalledTimes(1);
    nav.blocker = { state: "unblocked" };
    fireEvent.click(screen.getByTestId("leave-steps-stay"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(proceed).not.toHaveBeenCalled();
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it("Leave without saving from a menu link goes where it was going, let through the block", async () => {
    const navigate = vi.fn();
    nav.navigate = navigate;
    const props = renderWizard();
    goToIncome();
    const input = await screen.findByLabelText("Amount for Salary");
    nav.blocker = {
      state: "blocked",
      reset: vi.fn(),
      location: routeAt("/app/accounts"),
    };
    fireEvent.change(input, { target: { value: "3200" } });
    nav.blocker = { state: "unblocked" };
    let blockedWhileLeaving: boolean | undefined;
    navigate.mockImplementation(() => {
      blockedWhileLeaving = nav.shouldBlock?.({
        currentLocation: routeAt("/app/budget"),
        nextLocation: routeAt("/app/accounts"),
        historyAction: NavigationType.Push,
      });
    });
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.discard }));
    expect(navigate).toHaveBeenCalledWith("/app/accounts");
    // The amount is still typed, yet this one navigation is not asked about again.
    expect(blockedWhileLeaving).toBe(false);
    expect(props.onUpdateEntry).not.toHaveBeenCalled();
    // The menu link goes on to its own page; the wizard's own exit is not used.
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it("Save and leave from a menu link saves, then goes where it was going", async () => {
    const navigate = vi.fn();
    nav.navigate = navigate;
    const props = renderWizard();
    goToIncome();
    const input = await screen.findByLabelText("Amount for Salary");
    // The menu link is pressed: the next render sees the blocked navigation.
    const reset = vi.fn();
    nav.blocker = {
      state: "blocked",
      reset,
      location: routeAt("/app/accounts"),
    };
    fireEvent.change(input, { target: { value: "3200" } });
    expect(reset).toHaveBeenCalledTimes(1);
    // Freed, as a save's revalidation would also leave it.
    nav.blocker = { state: "unblocked" };
    fireEvent.click(screen.getByRole("button", { name: LEAVE_STEPS_COPY.save }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/app/accounts"));
    expect(props.onUpdateEntry).toHaveBeenCalledWith(
      "entry-1",
      expect.objectContaining({ amount: 3200 }),
    );
    expect(props.onCancel).not.toHaveBeenCalled();
  });
});

describe("BudgetSetupWizard: one card height, scrolling inside", () => {
  const props = {
    onAddEntry: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn(),
    onComplete: vi.fn(),
    onDeleteEntry: vi.fn().mockResolvedValue(undefined),
    onUpdateEntry: vi.fn().mockResolvedValue(undefined),
  };

  it("starts each step at the top of its scroll box", async () => {
    render(
      <BudgetSetupWizard {...props} entries={mockEntries} mode="edit" monthlyTakeHome={2400} />,
    );
    const box = screen.getByTestId("wizard-step-scroll");
    box.scrollTop = 180;
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByRole("heading", { name: "Housing" });
    expect(box.scrollTop).toBe(0);
  });

  it("is a named, focusable region only while its content overflows", async () => {
    render(
      <BudgetSetupWizard {...props} entries={mockEntries} mode="edit" monthlyTakeHome={2400} />,
    );
    const box = screen.getByTestId("wizard-step-scroll");
    expect(box.getAttribute("tabindex")).toBeNull();
    expect(screen.queryByRole("region", { name: "Income" })).toBeNull();
    // 900 of content in a 500 box, as the browser would measure it.
    Object.defineProperty(box, "scrollHeight", {
      configurable: true,
      value: 900,
    });
    Object.defineProperty(box, "clientHeight", {
      configurable: true,
      value: 500,
    });
    fireEvent.scroll(box);
    const region = await screen.findByRole("region", { name: "Income" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.dataset.moreBelow).toBe("true");
    expect(region.dataset.moreAbove).toBe("false");
  });
});

const childRow = (over: Partial<BudgetEntry>): BudgetEntry => ({
  ...mockEntries[1],
  category: "children",
  ...over,
});
const drawForChildCosts = (entries: Array<BudgetEntry>) => {
  const props = {
    onAddEntry: vi.fn().mockResolvedValue(undefined),
    onUpdateEntry: vi.fn().mockResolvedValue(undefined),
  };
  render(
    <BudgetSetupWizard
      {...props}
      entries={entries}
      mode="edit"
      monthlyTakeHome={null}
      onCancel={vi.fn()}
      onComplete={vi.fn()}
      onDeleteEntry={vi.fn()}
    />,
  );
  return props;
};
const nextStep = async (title: string) => {
  fireEvent.click(screen.getByRole("button", { name: /next/i }));
  await screen.findByRole("heading", { level: 2, name: title });
};
const goToExpenses = async () => {
  await nextStep("Housing");
  await nextStep("Bills");
  expect(screen.queryByRole("button", { name: "Costs for children" })).toBeNull();
  await nextStep("Expenses");
};

describe("BudgetSetupWizard: costs for children", () => {
  it("offers them closed on the Expenses step only, and adds the one chosen", async () => {
    const { onAddEntry } = drawForChildCosts([]);
    await goToExpenses();
    expect(screen.queryByRole("heading", { name: "Children" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Costs for children" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add childcare or nursery" }));
    });
    expect(onAddEntry).toHaveBeenCalledTimes(1);
    expect(onAddEntry).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Childcare or nursery", category: "children", amount: 0 }),
    );
    await nextStep("Savings");
    expect(screen.queryByRole("button", { name: "Costs for children" })).toBeNull();
  });

  it("fills in the amount of one already added there, so it is not left at £0 unseen", async () => {
    const { onUpdateEntry } = drawForChildCosts([
      childRow({ id: "uniform", name: "School uniform", amount: 0, frequency: "annual" }),
    ]);
    await goToExpenses();
    expect(screen.getByRole("heading", { level: 3, name: "Children" })).toBeDefined();
    fireEvent.change(screen.getByRole("textbox", { name: "Amount for School uniform" }), {
      target: { value: "180" },
    });
    await nextStep("Savings");
    expect(onUpdateEntry).toHaveBeenCalledWith("uniform", { amount: 180 });
  });
});

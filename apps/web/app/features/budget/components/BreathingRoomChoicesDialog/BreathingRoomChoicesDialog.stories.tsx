import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { useLateComponent } from "~/hooks/useLateComponent";
import type { BudgetEntry } from "~/types/budget";
import {
  fetchBreathingRoomChoicesForm,
  fetchedBreathingRoomChoicesForm,
} from "../BreathingRoomChoicesForm/breathingRoomChoicesFormFile";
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

const WithForm = (props: Omit<BreathingRoomChoicesDialogProps, "lateForm">) => {
  const lateForm = useLateComponent(fetchedBreathingRoomChoicesForm, fetchBreathingRoomChoicesForm);
  return <BreathingRoomChoicesDialog {...props} lateForm={lateForm} />;
};

const meta: Meta<typeof WithForm> = {
  title: "3. Patterns/Budget/BreathingRoomChoicesDialog",
  component: WithForm,
  parameters: { layout: "padded" },
  args: {
    entries: [
      entry({ id: "rent", category: "housing", name: "Rent", amount: 1200 }),
      entry({ id: "food", category: "food", name: "Groceries", amount: 300 }),
      entry({ id: "car", category: "debt", name: "Car loan", amount: 250, isEssential: false }),
      entry({ id: "gym", category: "expenses", name: "Gym", amount: 40, isEssential: false }),
      entry({ id: "salary", category: "income", name: "Salary", amount: 2500, isIncome: true }),
      entry({ id: "lodger", category: "income", name: "Lodger", amount: 600, isIncome: true }),
    ],
    accounts: [
      { id: "cur", name: "Current", type: "Current", balance: 1000 },
      { id: "easy", name: "Easy access", type: "Saving", balance: 5000 },
      { id: "isa", name: "Stocks ISA", type: "Investment", balance: 9000 },
    ],
    accountDetails: [],
    choices: { excludedAccountIds: [], keptIncomeIds: [] },
    onOpenFailed: fn(),
    onSaveChoices: fn(async () => {}),
    essentialSaverFor: () => fn(async () => {}),
  },
};

export default meta;
type Story = StoryObj<typeof WithForm>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
const openDialog = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    within(canvasElement).getAllByRole("button", { name: "Edit breathing room" })[0],
  );
  return within(canvasElement.ownerDocument.body).findByRole("dialog", {
    name: "Edit breathing room",
  });
};

/** The default: every account ticked, no income kept, the figure as it always was. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(within(dialog).getAllByRole("checkbox", { checked: true })).toHaveLength(3);
    await expect(within(dialog).getAllByRole("checkbox", { checked: false })).toHaveLength(2);
  },
};

/** The ISA left out and the lodger's rent kept. */
export const WithChoices: Story = {
  args: { choices: { excludedAccountIds: ["isa"], keptIncomeIds: ["lodger"] } },
  play: async ({ canvasElement, args }) => {
    const dialog = await openDialog(canvasElement);
    const isa = within(dialog).getByRole("checkbox", { name: /Stocks ISA/ });
    await expect(isa).not.toBeChecked();
    await userEvent.click(isa);
    await expect(args.onSaveChoices).toHaveBeenCalledWith({ breathingRoomExcludedAccountIds: [] });
  },
};

/** No accounts and no income yet: each group says so. */
export const Empty: Story = {
  args: { accounts: [], entries: [] },
};

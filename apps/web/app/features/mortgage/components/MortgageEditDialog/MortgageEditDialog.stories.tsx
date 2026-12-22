import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { MortgageEditDialog } from "./MortgageEditDialog";

const meta: Meta<typeof MortgageEditDialog> = {
  title: "3. Patterns/Mortgage/MortgageEditDialog",
  component: MortgageEditDialog,
  parameters: { layout: "padded" },
  args: {
    open: true,
    onOpenChange: fn(),
    propertyCategory: "residential",
    canSaveFigures: true,
    canSaveTerm: true,
    mortgageAccounts: [{ id: "m1", name: "HSBC Fixed Mortgage", balance: -150_000 }],
    selectedAccountId: "m1",
    onSelectAccount: fn(),
    editLoanAmount: 150_000,
    editInterestRate: "4.5",
    editTermYears: "25",
    editTermMonths: "0",
    editMortgageType: "repayment",
    editFixEndDate: "",
    editPayment: 833.76,
    saveError: null,
    onAddAccount: fn(),
    onSave: fn(),
    onEditLoanAmountChange: fn(),
    onEditInterestRateChange: fn(),
    onEditTermYearsChange: fn(),
    onEditTermMonthsChange: fn(),
    onEditMortgageTypeChange: fn(),
    onEditFixEndDateChange: fn(),
    editMonthlyPayment: 833.76,
    onEditMonthlyPaymentChange: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof MortgageEditDialog>;

// The dialog renders in a portal, so queries run against the document body.
export const Residential: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    const save = body.getAllByRole("button", { name: "Save" })[0];
    if (!save) {
      throw new Error("Save button missing");
    }
    await userEvent.click(save);
    await expect(args.onSave).toHaveBeenCalled();
  },
};

/** No payment entered: the estimate shows in whole pounds; the term is in years and months. */
export const NoPaymentEntered: Story = {
  args: {
    editMonthlyPayment: null,
    editTermYears: "18",
    editTermMonths: "2",
    editPayment: 1250.32,
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getAllByText("Monthly payment (estimate)")[0]).toBeInTheDocument();
    await expect(body.getAllByLabelText(/^Months/)[0]).toHaveValue("2");
  },
};

/** Two possible homes: the form asks which one the mortgage is on. */
export const ChooseProperty: Story = {
  args: {
    homeValueMode: "fromAccounts",
    propertyOptions: [
      { id: "h1", name: "Home" },
      { id: "h2", name: "Holiday cottage" },
    ],
    editPropertyId: "",
    onEditPropertyChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.selectOptions(
      body.getByLabelText("Which property is this mortgage on"),
      "Holiday cottage",
    );
    await expect(args.onEditPropertyChange).toHaveBeenCalledWith("h2");
  },
};

export const BuyToLet: Story = {
  args: { propertyCategory: "btl", canSaveTerm: false, mortgageAccounts: [] },
};

export const NoAccount: Story = {
  args: { canSaveFigures: false, canSaveTerm: false, mortgageAccounts: [] },
};

export const Dark: Story = { globals: { theme: "dark" } };

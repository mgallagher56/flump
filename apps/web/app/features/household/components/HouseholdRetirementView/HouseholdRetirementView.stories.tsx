import { HOUSEHOLD_RETIREMENT } from "@flump/copy/household";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { HouseholdRetirementViewData } from "../../household";
import { HouseholdRetirementView } from "./HouseholdRetirementView";

const BOTH_SHARING: HouseholdRetirementViewData = {
  withName: "Sam",
  retirement: {
    members: [
      {
        addedBy: "you",
        retirementAge: 65,
        alreadyRetired: false,
        includesStatePension: false,
        incomeUnavailable: null,
        yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
        statePensionYearlyGbp: 11_973,
      },
      {
        addedBy: "other",
        retirementAge: 67,
        alreadyRetired: false,
        includesStatePension: true,
        incomeUnavailable: null,
        yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
        statePensionYearlyGbp: 11_973,
      },
    ],
    beforeBothRetired: null,
    combined: {
      fromLaterRetirement: true,
      yearlyIncomeAfterTaxGbp: { lower: 34_700, middle: 41_500, higher: 49_500 },
    },
    target: {
      yearlyGbp: 40_000,
      differenceGbp: { lower: -5300, middle: 1500, higher: 9500 },
    },
  },
};

/** You retire first: your own income shows for the years until both have. */
const BEFORE_BOTH: HouseholdRetirementViewData = {
  ...BOTH_SHARING,
  retirement: BOTH_SHARING.retirement && {
    ...BOTH_SHARING.retirement,
    beforeBothRetired: {
      retiredFirst: "you",
      yearlyIncomeAfterTaxGbp: { lower: 9800, middle: 13_400, higher: 17_900 },
      includesStatePension: false,
    },
  },
};

const ONE_SHARING: HouseholdRetirementViewData = {
  withName: "Sam",
  retirement: {
    members: [
      {
        addedBy: "you",
        retirementAge: 65,
        alreadyRetired: false,
        includesStatePension: false,
        incomeUnavailable: null,
        yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
        statePensionYearlyGbp: 11_973,
      },
    ],
    beforeBothRetired: null,
    combined: {
      fromLaterRetirement: false,
      yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
    },
    target: null,
  },
};

const TAX_NOT_WORKED_OUT: HouseholdRetirementViewData = {
  withName: "Sam",
  retirement: {
    members: [
      {
        addedBy: "you",
        retirementAge: 65,
        alreadyRetired: false,
        includesStatePension: true,
        incomeUnavailable: null,
        yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
        statePensionYearlyGbp: 11_973,
      },
      {
        addedBy: "other",
        retirementAge: 67,
        alreadyRetired: false,
        includesStatePension: false,
        incomeUnavailable: "taxNotWorkedOut",
        yearlyIncomeAfterTaxGbp: null,
        statePensionYearlyGbp: null,
      },
    ],
    beforeBothRetired: null,
    combined: null,
    target: null,
  },
};

const EMPTY_VIEW: HouseholdRetirementViewData = {
  withName: "Sam",
  retirement: {
    members: [],
    beforeBothRetired: null,
    combined: null,
    target: null,
  },
};

const meta: Meta<typeof HouseholdRetirementView> = {
  title: "3. Patterns/Household/HouseholdRetirementView",
  component: HouseholdRetirementView,
  parameters: { layout: "padded" },
  args: {
    data: BOTH_SHARING,
    onSaveTarget: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof HouseholdRetirementView>;

export const BothSharing: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("You")).toBeInTheDocument();
    await expect(canvas.getByText("Sam")).toBeInTheDocument();
    await expect(canvas.getByText(HOUSEHOLD_RETIREMENT.perPersonTaxNote)).toBeInTheDocument();
    await expect(canvas.getByText(HOUSEHOLD_RETIREMENT.laterRetirementNote)).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Clear target" }));
    await expect(args.onSaveTarget).toHaveBeenCalledWith(null);
  },
};

export const BothSharingDark: Story = { globals: { theme: "dark" } };

export const BeforeBothRetired: Story = {
  args: { data: BEFORE_BOTH },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(HOUSEHOLD_RETIREMENT.beforeBothTitle)).toBeInTheDocument();
    await expect(canvas.getByText(/^Sam's pay from work is not counted/)).toBeInTheDocument();
  },
};

export const BeforeBothRetiredDark: Story = { ...BeforeBothRetired, globals: { theme: "dark" } };

export const OneSharing: Story = {
  args: { data: ONE_SHARING },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("You")).toBeInTheDocument();
    await expect(
      canvas.getByText(
        "Yearly income after tax from your retirement. Does not include your State Pension.",
      ),
    ).toBeInTheDocument();
    await expect(canvas.queryByText("Sam")).not.toBeInTheDocument();
  },
};

export const OneSharingDark: Story = { ...OneSharing, globals: { theme: "dark" } };

export const TaxNotWorkedOut: Story = {
  args: { data: TAX_NOT_WORKED_OUT },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("Their income after tax could not be worked out for this plan."),
    ).toBeInTheDocument();
  },
};

export const TaxNotWorkedOutDark: Story = { ...TaxNotWorkedOut, globals: { theme: "dark" } };

export const Empty: Story = { args: { data: EMPTY_VIEW } };

export const EmptyDark: Story = { ...Empty, globals: { theme: "dark" } };

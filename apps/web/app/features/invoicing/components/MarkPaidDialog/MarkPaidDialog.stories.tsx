import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { MarkPaidDialog } from "./MarkPaidDialog";

const meta: Meta<typeof MarkPaidDialog> = {
  title: "3. Patterns/Invoicing/MarkPaidDialog",
  component: MarkPaidDialog,
  args: {
    open: true,
    invoice: { invoiceNumber: "INV-0001", issueDate: "2026-11-06" },
    otherIncomeTaxYears: [],
    todayIso: "2026-11-21",
    onCancel: fn(),
    onConfirm: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof MarkPaidDialog>;

const body = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body);

/** Opens on today, with the tax year it will count in. */
export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const dialog = body(canvasElement).getByRole("dialog", { name: "Mark INV-0001 as paid?" });
    await expect(
      within(dialog).getByText("It will count as paid in the 2026/27 tax year."),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    await expect(args.onConfirm).toHaveBeenCalledWith("2026-11-21", true);
  },
};

export const Dark: Story = {
  parameters: { themes: { themeOverride: "dark" } },
};

/** An invoice dated ahead of today: the field line shows and nothing is sent. */
export const BeforeIssueDate: Story = {
  args: { invoice: { invoiceNumber: "INV-0001", issueDate: "2026-11-25" } },
  play: async ({ args, canvasElement }) => {
    const dialog = body(canvasElement).getByRole("dialog", { name: "Mark INV-0001 as paid?" });
    const field = within(dialog).getByLabelText("Paid date");
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    await expect(
      within(dialog).getByText("The paid date cannot be before the issue date, 25 Nov 2026."),
    ).toBeInTheDocument();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(args.onConfirm).not.toHaveBeenCalled();
  },
};

/** That tax year already has self-employed income: unticked, with the reason. */
export const OtherIncomeThatYear: Story = {
  args: { otherIncomeTaxYears: ["2026/27"] },
  play: async ({ canvasElement }) => {
    const dialog = body(canvasElement).getByRole("dialog", { name: "Mark INV-0001 as paid?" });
    await expect(within(dialog).getByRole("checkbox")).not.toBeChecked();
  },
};

/** Already paid: a new date, and where its Self Assessment income goes. */
export const ChangePaidDate: Story = {
  args: {
    invoice: { invoiceNumber: "INV-0001", issueDate: "2026-03-20" },
    payment: { paidDate: "2026-11-10", recordDate: "2026-04-02" },
    otherIncomeTaxYears: ["2026/27"],
  },
  play: async ({ canvasElement }) => {
    const dialog = body(canvasElement).getByRole("dialog", {
      name: "Change the paid date of INV-0001",
    });
    await expect(within(dialog).getByText(/moves from 2025\/26 to 2026\/27/)).toBeInTheDocument();
    await expect(within(dialog).queryByRole("checkbox")).toBeNull();
  },
};

/** Outside the UK: the paid date alone, with no UK tax year and nothing for Self Assessment. */
export const OutsideUk: Story = {
  args: { ukRules: false, selfAssessmentOn: false },
  play: async ({ args, canvasElement }) => {
    const dialog = body(canvasElement).getByRole("dialog", { name: "Mark INV-0001 as paid?" });
    await expect(within(dialog).queryByText(/tax year|Self Assessment/)).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    await expect(args.onConfirm).toHaveBeenCalledWith("2026-11-21", false);
  },
};

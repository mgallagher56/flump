import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { NetWorthChoices } from "./NetWorthChoices";

const meta: Meta<typeof NetWorthChoices> = {
  title: "3. Patterns/Settings/NetWorthChoices",
  component: NetWorthChoices,
  parameters: { layout: "padded" },
  args: {
    countProperty: true,
    countStudentLoan: false,
    countPension: false,
    onSave: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof NetWorthChoices>;

export const Defaults: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const studentLoan = canvas.getByRole("switch", {
      name: "Count your student loan as a debt",
    });
    await userEvent.click(studentLoan);
    await expect(args.onSave).toHaveBeenCalledWith({ netWorthCountsStudentLoan: true });
  },
};

export const BothOff: Story = {
  args: { countProperty: false, countStudentLoan: false, countPension: false },
};

/** The pension choice on: pensions count in what you own. */
export const PensionOn: Story = {
  args: { countPension: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const pension = canvas.getByRole("switch", { name: "Count your pensions in what you own" });
    await expect(pension).toBeChecked();
    await userEvent.click(pension);
    await expect(args.onSave).toHaveBeenCalledWith({ netWorthCountsPension: false });
  },
};

export const SaveFails: Story = {
  args: {
    onSave: fn(async () => {
      throw new Error("failed");
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("switch", {
        name: "Count property you own, less the mortgage on it",
      }),
    );
    await expect(await canvas.findByRole("alert")).toBeDefined();
  },
};

/** With no student loan or pension account, only the property choice is offered. */
export const PropertyOnly: Story = {
  args: { showStudentLoan: false, showPension: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("switch")).toHaveLength(1);
    await expect(
      canvas.getByRole("switch", { name: "Count property you own, less the mortgage on it" }),
    ).toBeInTheDocument();
  },
};

/** With no property, mortgage or pension account, only the student loan choice is offered. */
export const StudentLoanOnly: Story = {
  args: { showProperty: false, showPension: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("switch")).toHaveLength(1);
    await expect(
      canvas.getByRole("switch", { name: "Count your student loan as a debt" }),
    ).toBeInTheDocument();
  },
};

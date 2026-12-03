import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { NetWorthChoices } from "./NetWorthChoices";

const meta: Meta<typeof NetWorthChoices> = {
  title: "3. Patterns/Settings/NetWorthChoices",
  component: NetWorthChoices,
  parameters: { layout: "padded" },
  args: { countProperty: true, countStudentLoan: false, onSave: fn(async () => undefined) },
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
  args: { countProperty: false, countStudentLoan: false },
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

/** With no student loan account, only the property choice is offered. */
export const PropertyOnly: Story = {
  args: { showStudentLoan: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("switch")).toHaveLength(1);
    await expect(
      canvas.getByRole("switch", { name: "Count property you own, less the mortgage on it" }),
    ).toBeInTheDocument();
  },
};

/** With no property or mortgage account, only the student loan choice is offered. */
export const StudentLoanOnly: Story = {
  args: { showProperty: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("switch")).toHaveLength(1);
    await expect(
      canvas.getByRole("switch", { name: "Count your student loan as a debt" }),
    ).toBeInTheDocument();
  },
};

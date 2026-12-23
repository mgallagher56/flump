import { STUDENT_LOAN_PENSION } from "@flump/copy/studentLoanPension";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { StudentLoanPensionCalculator } from "./StudentLoanPensionCalculator";

const meta: Meta<typeof StudentLoanPensionCalculator> = {
  title: "5. Calculators/StudentLoanPensionCalculator",
  tags: ["visual"],
  component: StudentLoanPensionCalculator,
  parameters: { layout: "padded" },
  args: {
    onSaveAndContinue: fn(),
    persistSeed: false,
    now: new Date("2026-12-22T12:00:00Z"),
  },
};

export default meta;
type Story = StoryObj<typeof StudentLoanPensionCalculator>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // 1,200 / (1 - 0.20 - 0.08 - 0.09) = 1,904.76.
    await expect(canvas.getByText("£1,905")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("switch", { name: STUDENT_LOAN_PENSION.alsoPostgrad }));
    // The postgraduate loan's 6% falls too: 1,200 / 0.57 = 2,105.26.
    await expect(await canvas.findByText("£2,105")).toBeInTheDocument();
    // The new row fades in; the accessibility check reads its colours once the fade ends.
    const finite = () =>
      canvasElement
        .getAnimations({ subtree: true })
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
    await waitFor(() => expect(finite()).toHaveLength(0), { timeout: 3000 });
  },
};

export const Light: Story = { ...Default, globals: { theme: "light" } };

export const Dark: Story = { ...Default, globals: { theme: "dark" } };

export const Mobile: Story = {
  args: { embedded: true },
  globals: { viewport: { value: "mobile1" } },
};

/** The loan would be cleared within the year: one line, never a figure. */
export const NoEstimate: Story = {
  args: { embedded: true, initialValues: { balance: 1500 } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(STUDENT_LOAN_PENSION.clearedWithinYear)).toBeInTheDocument();
    await expect(canvas.queryByRole("list")).toBeNull();
  },
};

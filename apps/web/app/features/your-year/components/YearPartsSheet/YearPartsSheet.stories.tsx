import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { YearPartsSheet } from "./YearPartsSheet";

const meta: Meta<typeof YearPartsSheet> = {
  title: "3. Components/Snapshot/YearPartsSheet",
  tags: ["visual"],
  component: YearPartsSheet,
  args: {
    open: true,
    onOpenChange: fn(),
    parts: { shown: ["netWorth", "own", "years"], onChange: fn(), error: null },
  },
};

export default meta;
type Story = StoryObj<typeof YearPartsSheet>;

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(await body.findAllByRole("checkbox")).toHaveLength(5);
  },
};

export const SaveFailed: Story = {
  args: {
    parts: {
      shown: ["netWorth", "own", "years"],
      onChange: fn(),
      error: "We could not save that choice. Try again.",
    },
  },
};

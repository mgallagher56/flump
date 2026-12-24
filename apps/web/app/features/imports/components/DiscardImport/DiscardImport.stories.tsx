import { DISCARDED_BATCH } from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { DiscardImport } from "./DiscardImport";

const meta: Meta<typeof DiscardImport> = {
  title: "3. Patterns/Imports/DiscardImport",
  component: DiscardImport,
  args: { onDiscard: fn(async () => DISCARDED_BATCH), onDiscarded: fn() },
};

export default meta;
type Story = StoryObj<typeof DiscardImport>;

export const Button: Story = {};

export const Confirming: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Discard" }));
    // The dialog fades in, so it is in the page before it can be seen.
    await waitFor(() => expect(screen.getByText("Discard this import?")).toBeVisible());
  },
};

import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { SendFeedbackDialog } from "./SendFeedbackDialog";

const meta: Meta<typeof SendFeedbackDialog> = {
  title: "3. Patterns/Send feedback/SendFeedbackDialog",
  component: SendFeedbackDialog,
  args: { open: true, onClose: fn() },
  parameters: {
    router: { location: { pathname: "/app/budget", search: "", hash: "", state: null, key: "s" } },
  },
};

export default meta;
type Story = StoryObj<typeof SendFeedbackDialog>;

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByRole("dialog", { name: "Send feedback" })).toBeInTheDocument();
    await expect(
      body.getByText(/Please leave out account numbers and amounts unless they help explain it\./),
    ).toBeInTheDocument();
  },
};

export const Dark: Story = { globals: { theme: "dark" }, play: Open.play };

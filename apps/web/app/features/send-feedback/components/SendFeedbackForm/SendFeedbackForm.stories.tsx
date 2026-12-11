import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SendFeedbackForm } from "./SendFeedbackForm";

const meta: Meta<typeof SendFeedbackForm> = {
  title: "3. Patterns/Send feedback/SendFeedbackForm",
  component: SendFeedbackForm,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: { status: "editing", onSubmit: fn(), onClose: fn() },
};

export default meta;
type Story = StoryObj<typeof SendFeedbackForm>;

export const Editing: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Send feedback" }));
    await expect(canvas.getByText("Write your message")).toBeInTheDocument();
    await userEvent.selectOptions(canvas.getByLabelText("What is it about?"), "idea");
    await userEvent.type(canvas.getByLabelText("Your message"), "A dark chart option");
    await userEvent.click(canvas.getByRole("button", { name: "Send feedback" }));
    await expect(args.onSubmit).toHaveBeenCalledWith({
      kind: "idea",
      message: "A dark chart option",
    });
  },
};

export const Sending: Story = { args: { status: "sending" } };

export const Failed: Story = {
  args: {
    status: "failed",
    error: "You have tried this a few times in a short while. Wait a little, then try again.",
  },
};

export const Sent: Story = {
  args: { status: "sent" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent(/^Feedback sent/);
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

export const FailedDark: Story = { ...Failed, globals: { theme: "dark" } };

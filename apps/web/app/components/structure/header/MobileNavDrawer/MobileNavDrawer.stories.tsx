import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import MobileNavDrawer from "./MobileNavDrawer";

const meta: Meta<typeof MobileNavDrawer> = {
  title: "3. Patterns/Navigation/MobileNavDrawer",
  component: MobileNavDrawer,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  args: {
    isOpen: true,
    onClose: fn(),
  },
  globals: { viewport: { value: "mobile1" } },
};

export default meta;
type Story = StoryObj<typeof MobileNavDrawer>;

export const Closes: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByLabelText("Close navigation menu"));
    await expect(args.onClose).toHaveBeenCalled();
  },
};

export const SignedOut: Story = {
  parameters: { router: { loaderData: { user: null } } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByRole("link", { name: /sign up/i })).toHaveAttribute("href", "/signup");
  },
};

export const Dark: Story = {
  globals: { theme: "dark" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByRole("dialog")).toBeInTheDocument();
  },
};

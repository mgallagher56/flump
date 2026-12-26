import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { SearchButton } from "./SearchButton";

const meta: Meta<typeof SearchButton> = {
  title: "3. Patterns/Navigation/SearchButton",
  component: SearchButton,
  render: function Bar() {
    const [open, setOpen] = useState(false);
    return <SearchButton open={open} theme="light" onOpenChange={setOpen} />;
  },
};
export default meta;
type Story = StoryObj<typeof SearchButton>;

export const Closed: Story = {};
export const ClosedDark: Story = { globals: { theme: "dark" } };

export const Opens: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Search" }));
    const search = await within(document.body).findByRole("dialog", { name: "Search" });
    await waitFor(() => expect(search).toBeVisible());
  },
};

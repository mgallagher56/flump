import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, screen, userEvent, within } from "storybook/test";
import { EditAccount } from "./EditAccount";

const Page = () => (
  <EditAccount
    account={{ id: "s1", name: "Holiday saver", type: "Savings", balance: 2000 }}
    accountId="s1"
  />
);

const Stub = createRoutesStub([{ path: "/", Component: Page }]);

const meta: Meta<typeof EditAccount> = {
  title: "3. Patterns/Accounts/EditAccount",
  component: EditAccount,
  parameters: { layout: "padded" },
  render: () => <Stub />,
};

export default meta;
type Story = StoryObj<typeof EditAccount>;

/** The button on an account's page, and the form it opens on the saved details. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole("button", { name: "Edit" }));
    await expect(await screen.findByRole("dialog", { name: "Edit account" })).toBeInTheDocument();
  },
};

import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, screen, userEvent, within } from "storybook/test";
import { CloseAccount } from "./CloseAccount";

/** Closes and reopens straight away, as the page does once the save answers. */
const Live = ({
  startClosed = false,
  sharedWithHousehold = false,
}: {
  startClosed?: boolean;
  sharedWithHousehold?: boolean;
}) => {
  const [closedOn, setClosedOn] = useState<string | null>(startClosed ? "2026-12-22" : null);
  return (
    <CloseAccount
      accountName="Holiday saver"
      closedOn={closedOn}
      error={null}
      onClose={() => setClosedOn("2026-12-22")}
      onDismiss={() => undefined}
      onReopen={() => setClosedOn(null)}
      sharedWithHousehold={sharedWithHousehold}
      status="idle"
    />
  );
};

const meta: Meta<typeof Live> = {
  title: "3. Patterns/Accounts/CloseAccount",
  component: Live,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof Live>;

/** The button at the foot of an open account's page, and the question it asks. */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Close account" }));
    await expect(
      screen.getByRole("alertdialog", { name: "Close Holiday saver?" }),
    ).toBeInTheDocument();
  },
};

/** Shared with the household: the question says that closing ends the sharing. */
export const SharedWithHousehold: Story = { ...Open, args: { sharedWithHousehold: true } };

export const Closed: Story = {
  args: { startClosed: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Reopen account" })).toBeInTheDocument();
  },
};

export const ClosedDark: Story = { ...Closed, globals: { theme: "dark" } };

export const OpenDark: Story = { globals: { theme: "dark" } };

const settled = {
  accountName: "Holiday saver",
  closedOn: "2026-12-22",
  onClose: () => undefined,
  onDismiss: () => undefined,
  onReopen: () => undefined,
} as const;

/** While the save is on its way. */
export const Reopening: Story = {
  render: () => <CloseAccount {...settled} error={null} status="pending" />,
};

/** The save failed: the reason, with the button still there. */
export const Failed: Story = {
  render: () => (
    <CloseAccount {...settled} error="We could not save that. Try again." status="failed" />
  ),
};

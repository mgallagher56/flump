import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { McpConnectedApp } from "../McpConnectedAppsCard/McpConnectedAppsCard";
import { WaitingAppRequest } from "./WaitingAppRequest";

const waiting: McpConnectedApp = {
  id: "conn_waiting",
  clientId: "https://claude.example/oauth/client.json",
  clientName: "Claude",
  status: "pending",
  createdAt: "2026-12-21T09:05:00.000Z",
  lastUsedAt: null,
};

const meta: Meta<typeof WaitingAppRequest> = {
  title: "3. Patterns/AI connections/WaitingAppRequest",
  component: WaitingAppRequest,
  parameters: { layout: "padded" },
  args: {
    apps: [waiting],
    onApprove: fn(async () => undefined),
    sharesData: true,
    sharedNames: ["Accounts and net worth", "Budget"],
  },
};

export default meta;
type Story = StoryObj<typeof WaitingAppRequest>;

export const Default: Story = {};

export const Dark: Story = { globals: { theme: "dark" } };

/** Approve asks first, naming the app and what it can read. */
export const Approve: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Approve Claude" }));
    await expect(await page.findByText("Approve Claude?")).toBeInTheDocument();
    await userEvent.click(page.getByRole("button", { name: "Approve" }));
    await expect(args.onApprove).toHaveBeenCalledWith("conn_waiting");
  },
};

export const NothingShared: Story = { args: { sharesData: false } };

export const SeveralApps: Story = {
  args: { apps: [waiting, { ...waiting, id: "conn_second", clientName: null }] },
};

import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { McpConnectedAppsCard } from "./McpConnectedAppsCard";
import type { McpConnectedApp } from "./McpConnectedAppsCard";

const apps: Array<McpConnectedApp> = [
  {
    id: "conn_waiting",
    clientId: "https://claude.example/oauth/client.json",
    clientName: "Claude",
    status: "pending",
    allowProposals: false,
    createdAt: "2026-12-21T09:05:00.000Z",
    lastUsedAt: null,
  },
  {
    id: "conn_approved",
    clientId: "https://chat.example/oauth/client.json",
    clientName: "chat.example",
    status: "approved",
    allowProposals: false,
    createdAt: "2026-12-18T14:00:00.000Z",
    lastUsedAt: "2026-12-20T16:45:00.000Z",
  },
  {
    id: "conn_gone",
    clientId: "client_01EXAMPLE",
    clientName: null,
    status: "revoked",
    allowProposals: false,
    createdAt: "2026-12-01T08:00:00.000Z",
    lastUsedAt: "2026-12-02T08:00:00.000Z",
  },
];

const meta: Meta<typeof McpConnectedAppsCard> = {
  title: "3. Patterns/AI connections/McpConnectedAppsCard",
  component: McpConnectedAppsCard,
  parameters: { layout: "padded" },
  args: {
    apps,
    onApprove: fn(async () => undefined),
    onDisconnect: fn(async () => undefined),
    onSetAllowProposals: fn(async () => undefined),
    sharesData: true,
  },
};

export default meta;
type Story = StoryObj<typeof McpConnectedAppsCard>;

/** A waiting app is approved only after a confirm that names it. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByTestId("connected-app-conn_waiting")).toHaveTextContent(
      "Waiting for approval",
    );
    await userEvent.click(canvas.getByTestId("approve-app-conn_waiting"));
    await expect(await page.findByText("Approve Claude?")).toBeInTheDocument();
    await userEvent.click(page.getByRole("button", { name: "Approve" }));
    await expect(args.onApprove).toHaveBeenCalledWith("conn_waiting");
  },
};

export const DefaultDark: Story = { globals: { theme: "dark" } };

/** The proposals switch on an approved app starts off. */
export const ProposalsSwitch: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole<HTMLInputElement>("switch", {
      name: "Let this app propose changes for you to review",
    });
    await expect(toggle.checked).toBe(false);
    await userEvent.click(toggle);
    await expect(args.onSetAllowProposals).toHaveBeenCalledWith("conn_approved", true);
  },
};

/** Disconnect asks first. */
export const Disconnect: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId("disconnect-app-conn_approved"));
    await expect(await page.findByText("Disconnect chat.example?")).toBeInTheDocument();
    await userEvent.click(page.getByRole("button", { name: "Disconnect" }));
    await expect(args.onDisconnect).toHaveBeenCalledWith("conn_approved");
  },
};

/** Nothing shared with AI: Approve waits, with a link to the choices. */
export const NothingShared: Story = {
  args: { sharesData: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("approve-app-conn_waiting")).toBeDisabled();
    await expect(canvas.getByTestId("connected-apps-needs-data")).toBeVisible();
  },
};

export const NothingSharedDark: Story = { args: { sharesData: false }, globals: { theme: "dark" } };

export const Empty: Story = { args: { apps: [] } };

export const EmptyDark: Story = { args: { apps: [] }, globals: { theme: "dark" } };

/** At phone width the rows stack, so the buttons stay on screen with no sideways scroll. */
export const Mobile: Story = {
  parameters: { viewport: { defaultViewport: "mobile1" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByTestId("connected-apps-list");
    await expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
    await expect(canvas.getByTestId("approve-app-conn_waiting")).toBeVisible();
  },
};

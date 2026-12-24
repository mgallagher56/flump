import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { readingWidth } from "~/features/settings/components/ConnectAiTab/ConnectAiTab.styles";
import { McpConnectedAppsCard } from "./McpConnectedAppsCard";
import type { McpConnectedApp } from "./McpConnectedAppsCard";

const apps: Array<McpConnectedApp> = [
  {
    id: "conn_waiting",
    clientId: "https://claude.example/oauth/client.json",
    clientName: "Claude",
    status: "pending",
    createdAt: "2026-12-21T09:05:00.000Z",
    lastUsedAt: null,
  },
  {
    id: "conn_approved",
    clientId: "https://chat.example/oauth/client.json",
    clientName: "chat.example",
    status: "approved",
    createdAt: "2026-12-18T14:00:00.000Z",
    lastUsedAt: "2026-12-20T16:45:00.000Z",
  },
  {
    id: "conn_gone",
    clientId: "client_01EXAMPLE",
    clientName: null,
    status: "revoked",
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
    sharesData: true,
    sharedNames: ["Accounts and net worth", "Budget"],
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

/** Approving names what the app can read; there is no switch for proposing changes. */
export const ApproveStep: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId("approve-app-conn_waiting"));
    const dialog = within(await page.findByRole("alertdialog"));
    await expect(dialog.queryByRole("switch")).toBeNull();
    await expect(dialog.getByText(/Accounts and net worth, Budget/)).toBeInTheDocument();
  },
};

export const ApproveStepDark: Story = { ...ApproveStep, globals: { theme: "dark" } };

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

export const NothingSharedDark: Story = {
  args: { sharesData: false },
  globals: { theme: "dark" },
};

export const Empty: Story = { args: { apps: [] } };

export const EmptyDark: Story = {
  args: { apps: [] },
  globals: { theme: "dark" },
};

/** In the tab's reading width a waiting app's two buttons never squeeze its name onto more lines. */
export const LongNameInReadingWidth: Story = {
  args: {
    apps: apps.slice(0, 1).map((app) => ({ ...app, clientName: "Claude Desktop at home" })),
  },
  decorators: [
    (StoryFn) => (
      <div className={readingWidth()}>
        <StoryFn />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const name = within(canvasElement).getByText("Claude Desktop at home");
    const lineHeight = Number.parseFloat(getComputedStyle(name).lineHeight);
    await expect(name.getBoundingClientRect().height).toBeLessThan(lineHeight * 1.5);
  },
};

/** At phone width the rows stack, so the buttons stay on screen with no sideways scroll. */
export const Mobile: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByTestId("connected-apps-list");
    await expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
    await expect(canvas.getByTestId("approve-app-conn_waiting")).toBeVisible();
  },
  globals: { viewport: { value: "mobile1" } },
};

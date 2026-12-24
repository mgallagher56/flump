import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { readingWidth } from "~/features/settings/components/ConnectAiTab/ConnectAiTab.styles";
import { McpConnectionCard } from "./McpConnectionCard";

// Sample values only, built at runtime with no entropy: never a real token.
const samplePrefix = (c: string) => `flump_pat_${c.repeat(4)}...${c.repeat(4)}`;

const meta: Meta<typeof McpConnectionCard> = {
  title: "3. Patterns/AI connections/McpConnectionCard",
  component: McpConnectionCard,
  parameters: { layout: "padded" },
  args: {
    onRevokeToken: fn(async () => undefined),
    onFetchContextPack: fn(async () => ({
      pack: { metadata: { isAnonymized: true } },
      markdown: "# Flump context pack\nStorybook export",
    })),
  },
};

export default meta;
type Story = StoryObj<typeof McpConnectionCard>;

/** The export starts closed to its heading. */
const openExport = async (canvasElement: HTMLElement) =>
  userEvent.click(
    within(canvasElement).getByRole("button", { name: "Export a summary for an AI assistant" }),
  );

const withTokens = [
  {
    id: "tok_existing_1",
    name: "Claude Desktop",
    tokenPrefix: samplePrefix("a"),
    scopes: ["mcp:read:anonymized", "write:stage"],
    anonymizeInstitutions: true,
    expiresAt: "2026-12-31T00:00:00.000Z",
    lastUsedAt: "2026-11-09T14:30:00.000Z",
    totalToolCalls: 1218,
    createdAt: "2026-10-01T10:00:00.000Z",
    isRevoked: false,
    isExpired: false,
  },
  {
    id: "tok_existing_2",
    name: "Old laptop",
    tokenPrefix: samplePrefix("b"),
    scopes: ["mcp:read:anonymized"],
    anonymizeInstitutions: true,
    expiresAt: "2026-11-01T00:00:00.000Z",
    lastUsedAt: null,
    totalToolCalls: 0,
    createdAt: "2026-08-01T12:00:00.000Z",
    isRevoked: true,
    isExpired: false,
  },
];

/** A person with no saved token sees only the summary. */
export const Default: Story = {
  args: { initialTokens: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByTestId("active-tokens-table")).toBeNull();
    await openExport(canvasElement);
    await expect(canvas.getByTestId("copy-context-pack-btn")).toBeEnabled();
  },
};

export const DefaultDark: Story = {
  args: { initialTokens: [] },
  globals: { theme: "dark" },
};

/** Two tokens, one disconnected: rows stack on phones, and Disconnect asks first. */
export const WithActiveTokens: Story = {
  args: { initialTokens: withTokens },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await expect(canvas.queryByRole("tab")).toBeNull();
    await expect(canvas.getByTestId("token-row-tok_existing_2")).toHaveTextContent("Disconnected");
    await expect(canvas.getByText("1,218 requests")).toBeInTheDocument();
    await expect(canvas.queryByTestId("revoke-token-tok_existing_2")).toBeNull();
    await userEvent.click(canvas.getByTestId("revoke-token-tok_existing_1"));
    await expect(await page.findByText("Disconnect Claude Desktop?")).toBeInTheDocument();
    await userEvent.click(page.getByRole("button", { name: "Disconnect" }));
    await expect(args.onRevokeToken).toHaveBeenCalledWith("tok_existing_1");
  },
};

export const WithActiveTokensDark: Story = {
  args: { initialTokens: withTokens },
  globals: { theme: "dark" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("active-tokens-table")).toBeVisible();
    await userEvent.click(canvas.getByTestId("revoke-token-tok_existing_1"));
    const page = within(canvasElement.ownerDocument.body);
    await expect(await page.findByText("Disconnect Claude Desktop?")).toBeInTheDocument();
  },
};

/**
 * In the tab's reading width a disconnected token that could propose changes, with a name of two
 * words: the name stays on one line.
 */
export const DisconnectedInReadingWidth: Story = {
  args: {
    initialTokens: withTokens.map((token) => ({
      ...token,
      isRevoked: true,
      scopes: ["write:stage"],
    })),
  },
  decorators: [
    (StoryFn) => (
      <div className={readingWidth()}>
        <StoryFn />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const name = within(canvasElement).getByText("Claude Desktop");
    const lineHeight = Number.parseFloat(getComputedStyle(name).lineHeight);
    await expect(name.getBoundingClientRect().height).toBeLessThan(lineHeight * 1.5);
  },
};

/** At phone width the rows stack, so Disconnect stays on screen with no sideways scroll. */
export const WithActiveTokensMobile: Story = {
  args: { initialTokens: withTokens },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByTestId("active-tokens-table");
    await expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
    await expect(canvas.getByTestId("revoke-token-tok_existing_1")).toBeVisible();
  },
  globals: { viewport: { value: "mobile1" } },
};

/** Nothing shared with AI yet: the summary waits, with a link to the choices. */
export const NothingShared: Story = {
  args: { sharesData: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openExport(canvasElement);
    // The section fades in as it opens.
    await waitFor(() => expect(canvas.getByTestId("export-needs-data")).toBeVisible());
    await expect(canvas.getByTestId("copy-context-pack-btn")).toBeDisabled();
  },
};

export const NothingSharedDark: Story = {
  ...NothingShared,
  globals: { theme: "dark" },
};

/**
 * With names and details shown to AI, the summary offers a switch that starts on (hidden) and can
 * only hide more.
 */
export const SummaryWithNamesShown: Story = {
  args: { showPersonalDetails: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await openExport(canvasElement);
    const toggle = canvas.getByRole("switch", {
      name: "Hide names and details in the summary",
    }) as HTMLInputElement;
    await expect(toggle.checked).toBe(true);
    await userEvent.click(toggle);
    await userEvent.click(canvas.getByTestId("copy-context-pack-btn"));
    await expect(args.onFetchContextPack).toHaveBeenCalledWith(false);
  },
};

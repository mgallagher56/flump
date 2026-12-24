import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { McpConnectionCard } from "./McpConnectionCard";
import type { McpTokenItem } from "./McpConnectionCard";

// Sample values only, built at runtime with no entropy: never a real token.
const samplePrefix = (c: string) => `flump_pat_${c.repeat(4)}...${c.repeat(4)}`;

const token = (overrides: Partial<McpTokenItem> = {}): McpTokenItem => ({
  id: "tok_1",
  name: "Claude Desktop",
  tokenPrefix: samplePrefix("a"),
  scopes: ["mcp:read:anonymized"],
  anonymizeInstitutions: true,
  expiresAt: null,
  lastUsedAt: null,
  totalToolCalls: 1234,
  createdAt: "2026-11-01T00:00:00.000Z",
  isRevoked: false,
  isExpired: false,
  ...overrides,
});

const openExport = () =>
  fireEvent.click(screen.getByRole("button", { name: "Export a summary for an AI assistant" }));

describe("McpConnectionCard", () => {
  it("shows only the summary export to a person with no token, and no way to make one", () => {
    render(<McpConnectionCard />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Export a summary for an AI assistant",
    ]);
    expect(screen.queryByTestId("active-tokens-table")).toBeNull();
    expect(screen.queryByRole("button", { name: /token/i })).toBeNull();
  });

  it("gives saved tokens their own section, so each can still be disconnected", () => {
    render(<McpConnectionCard initialTokens={[token()]} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Connection tokens",
      "Export a summary for an AI assistant",
    ]);
    expect(screen.getByRole("button", { name: "Disconnect Claude Desktop" })).toBeDefined();
    expect(screen.queryByRole("button", { name: /create/i })).toBeNull();
  });

  it("holds back the summary while nothing is shared, and links to the choices", () => {
    const { unmount } = render(<McpConnectionCard sharesData={false} />);
    openExport();
    const note = screen.getByTestId("export-needs-data");
    expect(note.textContent).toBe(
      "Turn on at least one item in What AI can use before you export a summary. Go to What AI can use",
    );
    expect(within(note).getByRole("link").getAttribute("href")).toBe("#ai-data-access");
    expect(screen.getByTestId<HTMLButtonElement>("copy-context-pack-btn").disabled).toBe(true);
    expect(screen.getByTestId<HTMLButtonElement>("download-md-btn").disabled).toBe(true);
    unmount();
    render(<McpConnectionCard sharesData />);
    openExport();
    expect(screen.queryByTestId("export-needs-data")).toBeNull();
    expect(screen.getByTestId<HTMLButtonElement>("copy-context-pack-btn").disabled).toBe(false);
  });

  it("lists each token as one row with en-GB counts and neutral badges", () => {
    render(
      <McpConnectionCard
        initialTokens={[
          token({ lastUsedAt: "2026-11-09T14:30:00.000Z" }),
          token({
            id: "tok_2",
            name: "Old",
            isRevoked: true,
            totalToolCalls: 1,
          }),
          token({ id: "tok_3", name: "Stale", isExpired: true }),
        ]}
      />,
    );
    const list = screen.getByTestId("active-tokens-table");
    expect(list.tagName).toBe("UL");
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    const first = screen.getByTestId("token-row-tok_1");
    expect(within(first).getByText("Claude Desktop")).toBeDefined();
    expect(within(first).getByText("1,234 requests")).toBeDefined();
    expect(within(first).getByText("Last used 09/11/2026")).toBeDefined();
    expect(within(first).getByText("Active")).toBeDefined();
    // Names follow the person's own setting, so no row says whether its names are shown.
    expect(screen.queryByText("Names hidden")).toBeNull();
    expect(screen.queryByText("Names shown")).toBeNull();
    expect(within(screen.getByTestId("token-row-tok_2")).getByText("1 request")).toBeDefined();
    expect(within(screen.getByTestId("token-row-tok_2")).getByText("Not used yet")).toBeDefined();
    // Disconnected and expired tokens keep their badge and lose the Disconnect button.
    expect(screen.getByText("Disconnected")).toBeDefined();
    expect(screen.getByText("Expired")).toBeDefined();
    expect(screen.getByTestId("revoke-token-tok_1")).toBeDefined();
    expect(screen.queryByTestId("revoke-token-tok_2")).toBeNull();
    expect(screen.queryByTestId("revoke-token-tok_3")).toBeNull();
    expect(screen.getByRole("button", { name: "Disconnect Claude Desktop" })).toBeDefined();
  });

  it("asks before disconnecting, then marks the token and raises a toast", async () => {
    const mockRevoke = vi.fn().mockResolvedValue(undefined);
    render(
      <ToastProvider>
        <McpConnectionCard initialTokens={[token()]} onRevokeToken={mockRevoke} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByTestId("revoke-token-tok_1"));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Disconnect Claude Desktop?")).toBeDefined();
    expect(mockRevoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("revoke-token-dialog-confirm"));
    await waitFor(() => expect(mockRevoke).toHaveBeenCalledWith("tok_1"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByText("Disconnected")).toBeDefined();
    expect(await screen.findByText("Token disconnected")).toBeDefined();
  });

  it("does nothing when the disconnect is cancelled", () => {
    const mockRevoke = vi.fn();
    render(<McpConnectionCard initialTokens={[token()]} onRevokeToken={mockRevoke} />);
    fireEvent.click(screen.getByTestId("revoke-token-tok_1"));
    fireEvent.click(screen.getByTestId("revoke-token-dialog-cancel"));
    expect(mockRevoke).not.toHaveBeenCalled();
    expect(screen.getByText("Active")).toBeDefined();
  });

  it("keeps a token active and shows an error when disconnecting fails", async () => {
    const revoke = vi.fn().mockRejectedValue(new Error("boom"));
    render(<McpConnectionCard initialTokens={[token()]} onRevokeToken={revoke} />);
    fireEvent.click(screen.getByTestId("revoke-token-tok_1"));
    fireEvent.click(screen.getByTestId("revoke-token-dialog-confirm"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "The token could not be disconnected. Try again in a moment.",
    );
    expect(screen.queryByText("Disconnected")).toBeNull();
  });

  it("exports with names hidden and offers no switch while names and details are off", async () => {
    const mockFetchPack = vi.fn().mockResolvedValue({ pack: {}, markdown: "# Flump" });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    render(<McpConnectionCard onFetchContextPack={mockFetchPack} />);
    openExport();
    expect(screen.queryByTestId("mcp-anonymize-toggle")).toBeNull();
    fireEvent.click(screen.getByTestId("copy-context-pack-btn"));
    await waitFor(() => expect(mockFetchPack).toHaveBeenCalledWith(true));
  });

  it("says when the server refuses the summary because nothing is shared", async () => {
    const refused = vi
      .fn()
      .mockRejectedValue(
        new Error("Turn on at least one item in What AI can use before you export a summary."),
      );
    render(<McpConnectionCard onFetchContextPack={refused} />);
    openExport();
    fireEvent.click(screen.getByTestId("copy-context-pack-btn"));
    expect((await screen.findByTestId("context-pack-error")).textContent).toBe(
      "Turn on at least one item in What AI can use before you export a summary.",
    );
  });

  it("exports the summary with names hidden unless the switch is turned off", async () => {
    const mockFetchPack = vi.fn().mockResolvedValue({ pack: {}, markdown: "# Flump" });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(
      <ToastProvider>
        <McpConnectionCard onFetchContextPack={mockFetchPack} showPersonalDetails />
      </ToastProvider>,
    );
    openExport();
    expect(screen.getByTestId("download-md-btn")).toBeDefined();
    expect(screen.getByTestId("download-json-btn")).toBeDefined();
    fireEvent.click(screen.getByTestId("copy-context-pack-btn"));
    await waitFor(() => expect(mockFetchPack).toHaveBeenCalledWith(true));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("# Flump"));
    expect(await screen.findByText("Summary copied")).toBeDefined();
    fireEvent.click(
      screen.getByRole("switch", {
        name: "Hide names and details in the summary",
      }),
    );
    fireEvent.click(screen.getByTestId("copy-context-pack-btn"));
    await waitFor(() => expect(mockFetchPack).toHaveBeenLastCalledWith(false));
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { ConnectAiTab } from "./ConnectAiTab";

const mcp = {
  tokens: null as Array<unknown> | null,
  create: vi.fn(),
  revoke: vi.fn(),
  contextPack: vi.fn(),
};
vi.mock("~/features/ai-connections/useMcpTokens", () => ({ useMcpTokens: () => mcp }));

describe("<ConnectAiTab />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mcp.tokens = null;
  });

  it("holds the Connect AI sections, one h2 each", () => {
    render(<ConnectAiTab />);
    expect(screen.getByRole("heading", { level: 2, name: "Connect AI (preview)" })).toBeDefined();
    expect(screen.getByTestId("offline-context-pack-card")).toBeDefined();
  });

  it("connects the card to the token API", () => {
    mcp.tokens = [];
    render(<ConnectAiTab />);
    expect(screen.queryByTestId("token-creation-unavailable")).toBeNull();
    fireEvent.click(screen.getByTestId("generate-token-trigger"));
    fireEvent.click(screen.getByTestId("confirm-generate-token"));
    expect(mcp.create).toHaveBeenCalledWith("Claude Desktop", true, 90, false);
  });

  it("links to Imports only once a token can stage", () => {
    mcp.tokens = [{ id: "t", name: "a", tokenPrefix: "p", scopes: ["mcp:read:anonymized"] }];
    const { unmount } = render(<ConnectAiTab />);
    expect(screen.queryByTestId("settings-imports-link")).toBeNull();
    unmount();
    mcp.tokens = [{ id: "t", name: "a", tokenPrefix: "p", scopes: ["write:stage"] }];
    render(<ConnectAiTab />);
    expect(screen.getByTestId("settings-imports-link").getAttribute("href")).toBe("/app/imports");
  });

  it("leaves out the Imports link while Imports is not open", () => {
    mcp.tokens = [{ id: "t", name: "a", tokenPrefix: "p", scopes: ["write:stage"] }];
    render(
      <RolloutFeaturesContext.Provider value={["connectAi"]}>
        <ConnectAiTab />
      </RolloutFeaturesContext.Provider>,
    );
    expect(screen.queryByTestId("settings-imports-link")).toBeNull();
  });
});

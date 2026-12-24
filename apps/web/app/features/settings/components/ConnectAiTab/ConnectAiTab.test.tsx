import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { McpConnectedApp } from "~/features/ai-connections/components/McpConnectedAppsCard/McpConnectedAppsCard";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { WaitingImportsContext } from "~/hooks/useWaitingImports";
import { ConnectAiTab } from "./ConnectAiTab";

vi.mock("react-router", async () => ({
  ...(await vi.importActual<typeof import("react-router")>("react-router")),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

const mcp = {
  tokens: null as Array<unknown> | null,
  create: vi.fn(),
  revoke: vi.fn(),
  contextPack: vi.fn(),
};
const reads = { tokens: 0, access: 0, connections: 0 };
const connected = {
  apps: null as Array<McpConnectedApp & { updatedAt: string }> | null,
  approve: vi.fn(),
  disconnect: vi.fn(),
  setAllowProposals: vi.fn(),
};
vi.mock("~/features/ai-connections/useMcpConnections", () => ({
  useMcpConnections: () => {
    reads.connections += 1;
    return connected;
  },
}));
const app = (over: Partial<McpConnectedApp> = {}): McpConnectedApp & { updatedAt: string } => ({
  id: "c1",
  clientId: "https://claude.example/c.json",
  clientName: "claude.example",
  status: "approved",
  allowProposals: false,
  createdAt: "2026-12-21T09:00:00.000Z",
  lastUsedAt: null,
  updatedAt: "2026-12-21T09:00:00.000Z",
  ...over,
});
const dataAccess = {
  access: null as null | {
    dataSets: Array<string>;
    showPersonalDetails: boolean;
    version: number;
    updatedAt: string | null;
  },
  status: "loading" as "loading" | "ready" | "failed",
  reload: vi.fn(),
  save: vi.fn(),
};
vi.mock("~/features/ai-connections/useAiDataAccess", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/features/ai-connections/useAiDataAccess")>()),
  useAiDataAccess: () => {
    reads.access += 1;
    return dataAccess;
  },
}));
const SHARING = {
  dataSets: ["budget"],
  showPersonalDetails: false,
  version: 1,
  updatedAt: "2026-12-20T10:00:00.000Z",
};
vi.mock("~/features/ai-connections/useMcpTokens", () => ({
  useMcpTokens: () => {
    reads.tokens += 1;
    return mcp;
  },
}));

describe("<ConnectAiTab />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mcp.tokens = null;
    connected.apps = null;
    reads.tokens = 0;
    reads.access = 0;
    reads.connections = 0;
    dataAccess.access = { ...SHARING };
    dataAccess.status = "ready";
  });

  it("holds the Connect AI sections, one h2 each, What AI can use first", () => {
    render(<ConnectAiTab />);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 3)).toEqual(["What AI can use", "Connected apps", "Connect AI"]);
    expect(screen.getByTestId("offline-context-pack-card")).toBeDefined();
  });

  it("connects the card to the token API", async () => {
    mcp.tokens = [];
    render(<ConnectAiTab />);
    expect(screen.queryByTestId("token-creation-unavailable")).toBeNull();
    fireEvent.click(screen.getByTestId("generate-token-trigger"));
    // The card awaits the create, then settles: let it finish.
    await act(async () => fireEvent.click(screen.getByTestId("confirm-generate-token")));
    expect(mcp.create).toHaveBeenCalledWith("Claude Desktop", 90, false);
  });

  it("holds back Create token until a data set is shared, pointing at What AI can use", () => {
    mcp.tokens = [];
    dataAccess.access = { ...SHARING, dataSets: [] };
    render(<ConnectAiTab />);
    expect(screen.queryByTestId("generate-token-trigger")).toBeNull();
    const notice = screen.getByTestId("token-needs-data");
    expect(notice.textContent).toContain(
      "Turn on at least one item in What AI can use before you create a token.",
    );
    expect(notice.querySelector("a")?.getAttribute("href")).toBe("#ai-data-access");
    expect(document.getElementById("ai-data-access")).not.toBeNull();
  });

  it("leaves Create token to the server while the choices are not known", () => {
    mcp.tokens = [];
    dataAccess.access = null;
    dataAccess.status = "failed";
    render(<ConnectAiTab />);
    expect(screen.getByTestId("generate-token-trigger")).toBeDefined();
    expect(screen.getByTestId("ai-data-access-load-error")).toBeDefined();
  });

  it("keeps one What AI can use card when its read fails while the tokens still load", () => {
    // Both cards were once keyed "loading" at the same time: React then kept the stale loading
    // card beside the failed one, so the tab showed two "What AI can use" headings.
    dataAccess.access = null;
    dataAccess.status = "loading";
    const { rerender } = render(<ConnectAiTab />);
    dataAccess.status = "failed";
    rerender(<ConnectAiTab />);
    expect(screen.getAllByRole("heading", { name: "What AI can use" })).toHaveLength(1);
    expect(screen.queryByText("Loading what AI can use")).toBeNull();
    expect(screen.getByTestId("ai-data-access-load-error")).toBeDefined();
  });

  it("offers only the data sets whose area is open", () => {
    render(
      <RolloutFeaturesContext.Provider value={["connectAi", "budget", "workLog"]}>
        <ConnectAiTab />
      </RolloutFeaturesContext.Provider>,
    );
    expect(
      screen
        .getAllByRole("switch")
        .filter((s) => s.id.startsWith("ai-data-set-"))
        .map((s) => s.id),
    ).toEqual([
      "ai-data-set-accounts",
      "ai-data-set-budget",
      "ai-data-set-workLog",
      "ai-data-set-profile",
    ]);
  });

  it("offers the summary's names switch only while names and details are on", () => {
    const { unmount } = render(<ConnectAiTab />);
    expect(screen.queryByTestId("mcp-anonymize-toggle")).toBeNull();
    unmount();
    dataAccess.access = { ...SHARING, showPersonalDetails: true };
    render(<ConnectAiTab />);
    expect(
      screen.getByRole<HTMLInputElement>("switch", {
        name: "Hide names and details in the summary",
      }).checked,
    ).toBe(true);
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

  it("links to Imports once an approved app may propose changes, not a waiting one", () => {
    connected.apps = [app({ status: "pending", allowProposals: true })];
    const { unmount } = render(<ConnectAiTab />);
    expect(screen.queryByTestId("settings-imports-link")).toBeNull();
    unmount();
    connected.apps = [app({ allowProposals: true })];
    render(<ConnectAiTab />);
    expect(screen.getByTestId("settings-imports-link")).toBeDefined();
  });

  it("connects Connected apps to its API, holding back Approve while nothing is shared", () => {
    connected.apps = [app({ status: "pending" })];
    dataAccess.access = { ...SHARING, dataSets: [] };
    render(<ConnectAiTab />);
    expect(screen.getByTestId("approve-app-c1").hasAttribute("disabled")).toBe(true);
    expect(screen.getByTestId("connected-apps-needs-data")).toBeDefined();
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

  it("says Connect AI is coming soon while it is not open, and reads no tokens", () => {
    render(
      <RolloutFeaturesContext.Provider value={["pay", "budget"]}>
        <ConnectAiTab />
      </RolloutFeaturesContext.Provider>,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Connect AI is coming soon" }),
    ).toBeDefined();
    expect(screen.queryByTestId("generate-token-trigger")).toBeNull();
    expect(reads.tokens).toBe(0);
    expect(reads.access).toBe(0);
    expect(reads.connections).toBe(0);
  });

  it("heads the tab with Imports and says what waits, even with no connection left", () => {
    render(
      <WaitingImportsContext.Provider value={1}>
        <ConnectAiTab />
      </WaitingImportsContext.Provider>,
    );
    expect(screen.getAllByRole("heading", { level: 2 })[0]?.textContent).toBe("Imports");
    expect(screen.getByText(/^An import is waiting for your review/)).toBeDefined();
  });
});

import { RECENT_LOGIN } from "@flump/copy/conflict";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { McpConnectedApp } from "~/features/ai-connections/mcpConnectedApp";
import type { SignInAgainButtonProps } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { WaitingImportsContext } from "~/hooks/useWaitingImports";
import { recentLoginRequired } from "~/testUtils/recentLoginRequired";
import { ConnectAiTab } from "./ConnectAiTab";

vi.mock("react-router", async () => ({
  ...(await vi.importActual<typeof import("react-router")>("react-router")),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("~/features/settings/components/SignInAgainButton/SignInAgainButton", () => ({
  SignInAgainButton: (props: SignInAgainButtonProps) => (
    <button type="button">{`Sign in again to ${props.returnPath}`}</button>
  ),
}));

const mcp = {
  tokens: null as Array<unknown> | null,
  revoke: vi.fn(),
  contextPack: vi.fn(),
};
const reads = { tokens: 0, access: 0, connections: 0 };
const connected = {
  apps: null as Array<McpConnectedApp> | null,
  approve: vi.fn(),
  disconnect: vi.fn(),
};
vi.mock("~/features/ai-connections/useMcpConnections", () => ({
  useMcpConnections: () => {
    reads.connections += 1;
    return connected;
  },
}));
const app = (over: Partial<McpConnectedApp> = {}): McpConnectedApp => ({
  id: "c1",
  clientId: "https://claude.example/c.json",
  clientName: "claude.example",
  status: "approved",
  createdAt: "2026-12-21T09:00:00.000Z",
  lastUsedAt: null,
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

const headings = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

const steps = () => screen.getByRole("button", { name: "Add Flump to your AI app" });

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

  it("sets up an AI app in three steps, in page order", () => {
    render(<ConnectAiTab serverUrl="https://api.flump.example/mcp" />);
    expect(headings().slice(0, 3)).toEqual([
      "What AI can use",
      "Add Flump to your AI app",
      "Connected apps",
    ]);
    expect(screen.getAllByText(/^Step \d$/).map((step) => step.textContent)).toEqual([
      "Step 1",
      "Step 2",
      "Step 3",
    ]);
    expect(screen.getByTestId("mcp-server-url").textContent).toBe("https://api.flump.example/mcp");
    expect(screen.getByTestId("offline-context-pack-card")).toBeDefined();
  });

  it("starts the set-up steps open until an app is approved, then closed, and leaves them once set", () => {
    connected.apps = [app({ status: "pending" })];
    const { rerender, unmount } = render(
      <ConnectAiTab serverUrl="https://api.flump.example/mcp" />,
    );
    expect(steps().getAttribute("aria-expanded")).toBe("true");
    // Approving on this page does not move what is above.
    connected.apps = [app()];
    rerender(<ConnectAiTab serverUrl="https://api.flump.example/mcp" />);
    expect(steps().getAttribute("aria-expanded")).toBe("true");
    unmount();
    render(<ConnectAiTab serverUrl="https://api.flump.example/mcp" />);
    expect(steps().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(steps());
    expect(steps().getAttribute("aria-expanded")).toBe("true");
  });

  it("shows no steps without an address to give, and offers no way to make a token", () => {
    mcp.tokens = [];
    render(<ConnectAiTab />);
    expect(screen.queryByTestId("ai-app-setup")).toBeNull();
    expect(screen.queryByRole("button", { name: /token/i })).toBeNull();
    expect(screen.queryByTestId("active-tokens-table")).toBeNull();
  });

  it("offers signing in again, back to Connect AI, when sharing more is refused for an old sign-in", async () => {
    dataAccess.status = "ready";
    dataAccess.access = { ...SHARING, dataSets: [] };
    dataAccess.save.mockRejectedValueOnce(recentLoginRequired());
    render(<ConnectAiTab />);
    fireEvent.click(screen.getByRole("switch", { name: /^Let AI use my Flump data/ }));
    expect(
      await screen.findByRole("button", {
        name: "Sign in again to /app/settings?tab=connect-ai",
      }),
    ).toBeDefined();
    expect(screen.getByTestId("ai-data-access-error").textContent).toBe(RECENT_LOGIN);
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
    fireEvent.click(screen.getByRole("button", { name: "Choose what AI can use" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Export a summary for an AI assistant" }));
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

  it("links to Imports once an app is approved, not while it waits", () => {
    connected.apps = [app({ status: "pending" })];
    const { unmount } = render(<ConnectAiTab />);
    expect(screen.queryByTestId("settings-imports-link")).toBeNull();
    unmount();
    connected.apps = [app()];
    render(<ConnectAiTab />);
    expect(screen.getByTestId("settings-imports-link")).toBeDefined();
  });

  it("opens with the request of an app that waits, above everything else, until it is approved", () => {
    connected.apps = [app({ status: "pending" })];
    const { rerender } = render(
      <WaitingImportsContext.Provider value={1}>
        <ConnectAiTab />
      </WaitingImportsContext.Provider>,
    );
    expect(screen.getByTestId("settings-connect-ai-tab").firstElementChild?.id).toBe(
      "waiting-app-request",
    );
    connected.apps = [app()];
    rerender(
      <WaitingImportsContext.Provider value={1}>
        <ConnectAiTab />
      </WaitingImportsContext.Provider>,
    );
    expect(screen.queryByTestId("waiting-app-request")).toBeNull();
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

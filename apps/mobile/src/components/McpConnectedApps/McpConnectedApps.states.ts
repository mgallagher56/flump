import type { McpConnectedApp, McpConnectedAppsProps } from "./McpConnectedApps";

const done = async () => true;
const noop = () => undefined;

const WAITING: McpConnectedApp = {
  id: "00000000-0000-4000-8000-000000000901",
  clientId: "https://claude.example/oauth/client.json",
  clientName: "Claude",
  status: "pending",
  createdAt: "2026-12-21T09:05:00.000Z",
  lastUsedAt: null,
};

const APPROVED: McpConnectedApp = {
  id: "00000000-0000-4000-8000-000000000902",
  clientId: "https://chat.example/oauth/client.json",
  clientName: "chat.example",
  status: "approved",
  createdAt: "2026-12-18T14:00:00.000Z",
  lastUsedAt: "2026-12-20T16:45:00.000Z",
};

const DISCONNECTED: McpConnectedApp = {
  id: "00000000-0000-4000-8000-000000000903",
  clientId: "client_01EXAMPLE",
  clientName: null,
  status: "revoked",
  createdAt: "2026-12-01T08:00:00.000Z",
  lastUsedAt: "2026-12-02T08:00:00.000Z",
};

const base = {
  onApprove: done,
  onDisconnect: done,
  error: null,
  needsData: false,
  sharedNames: ["Budget", "Accounts and net worth"],
  step: "Step 3",
  onGoToDataAccess: noop,
  onNotify: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mcpConnectedAppsStates = {
  loading: { ...base, apps: null },
  empty: { ...base, apps: [] },
  notLoaded: { ...base, apps: [], loadFailed: true },
  mixed: { ...base, apps: [WAITING, APPROVED, DISCONNECTED] },
  nothingShared: { ...base, apps: [WAITING], needsData: true },
  failed: {
    ...base,
    apps: [APPROVED],
    error: "The app could not be disconnected. Try again in a moment.",
  },
} satisfies Record<string, McpConnectedAppsProps>;

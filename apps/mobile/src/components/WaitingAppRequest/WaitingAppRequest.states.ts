import type { McpConnectedApp } from "../McpConnectedApps/McpConnectedApps";
import type { WaitingAppRequestProps } from "./WaitingAppRequest";

const noop = () => undefined;

export const WAITING: McpConnectedApp = {
  id: "00000000-0000-4000-8000-000000000911",
  clientId: "https://claude.example/oauth/client.json",
  clientName: "Claude",
  status: "pending",
  createdAt: "2026-12-21T09:05:00.000Z",
  lastUsedAt: null,
};

const base = {
  apps: [WAITING],
  needsData: false,
  sharedNames: ["Budget", "Accounts and net worth"],
  onApprove: async () => true,
  error: null,
  onGoToDataAccess: noop,
  onGoToApps: noop,
  onNotify: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const waitingAppRequestStates = {
  one: base,
  nothingShared: { ...base, needsData: true },
  many: {
    ...base,
    apps: [WAITING, { ...WAITING, id: "00000000-0000-4000-8000-000000000912", clientName: null }],
  },
} satisfies Record<string, WaitingAppRequestProps>;

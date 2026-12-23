import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the loader needs the real `data`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const loadWorkspacePicture =
  vi.fn<(args: LoaderFunctionArgs) => Promise<ReturnType<typeof snapshot>>>();
const backendFetch =
  vi.fn<(endpoint: string, opts?: { accessToken?: string | null }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspacePicture: (...a: Parameters<typeof loadWorkspacePicture>) =>
    loadWorkspacePicture(...a),
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: vi.fn(),
  requireAccessToken: vi.fn(),
}));

import { loader } from "./app.accounts._index";

interface SavedRows {
  accounts: Array<object>;
  closedAccounts: Array<object>;
  accountDetails: Array<object>;
  picture: object | null;
}

const snapshot = (accessToken?: string, rows: Partial<SavedRows> = {}) => {
  const saved: SavedRows = {
    accounts: [],
    closedAccounts: [],
    accountDetails: [],
    picture: null,
    ...rows,
  };
  return { ...saved, bankConnections: [], user: null, accessToken, userProfile: null };
};

const load = async () => {
  const request = new Request("http://localhost/accounts");
  const result = await loader({
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  });
  return result.data;
};

// D8: the bank connections block shows only for owner-allowlisted accounts, decided by the
// backend capability (E19 D3-B). The loader fails closed.
describe("accounts loader bank connect capability", () => {
  beforeEach(() => {
    loadWorkspacePicture.mockReset();
    backendFetch.mockReset();
  });

  it("is off without an access token, and never asks the backend", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot());
    expect((await load()).bankConnectionsEnabled).toBe(false);
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("is on only when the capability says enabled", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot("token"));
    backendFetch.mockResolvedValue({ enabled: true });
    expect((await load()).bankConnectionsEnabled).toBe(true);
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/bank-connections/capability");
  });

  it("is off when the capability call fails", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot("token"));
    backendFetch.mockRejectedValue(new Error("feature_disabled"));
    expect((await load()).bankConnectionsEnabled).toBe(false);
  });

  it("no longer sends a savings allowance band (the ISA card moved to savings)", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot());
    expect(await load()).not.toHaveProperty("psaTaxBand");
  });
});

const pictureOf = (netWorth: number) => ({
  netWorth: {
    netWorth,
    totalAssets: netWorth,
    totalLiabilities: 0,
    basis: DEFAULT_NET_WORTH_BASIS,
    leftOut: [],
  },
});
const savings = { id: "acc-1", name: "Savings", type: "Savings", balance: 5000 };

// The header's trend bars (Trello backlog, 18 Dec 2026): built as Home's are, from the recorded
// months under the same net worth choices as today's figure.
describe("accounts loader net worth trend", () => {
  beforeEach(() => {
    loadWorkspacePicture.mockReset();
    backendFetch.mockReset();
  });

  it("is null with no net worth (no accounts)", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot());
    expect((await load()).netWorthTrend).toBeNull();
  });

  it("is null before the first recorded month, so the figure shows alone", async () => {
    loadWorkspacePicture.mockResolvedValue(
      snapshot(undefined, { accounts: [savings], picture: pictureOf(5000) }),
    );
    expect((await load()).netWorthTrend).toBeNull();
  });

  it("draws the recorded months and today's figure", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-18T12:00:00Z"));
    try {
      loadWorkspacePicture.mockResolvedValue(
        snapshot(undefined, {
          accounts: [savings],
          accountDetails: [
            { accountId: "acc-1", year: 2026, month: 10, value: 4000 },
            { accountId: "acc-1", year: 2026, month: 11, value: 4500 },
          ],
          picture: pictureOf(5000),
        }),
      );
      const trend = (await load()).netWorthTrend;
      const bars = trend?.bars ?? [];
      expect(bars.map((bar) => [bar.month, bar.netWorth, bar.isToday])).toEqual([
        ["2026-10", 4000, false],
        ["2026-11", 4500, false],
        ["2026-12", 5000, true],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});

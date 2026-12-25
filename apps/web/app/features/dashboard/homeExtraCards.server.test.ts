import type { FeatureKey } from "@flump/api-contract";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { loadCardsOnHome, loadHomeExtraCards } from "./homeExtraCards.server";

const mocks = vi.hoisted(() => ({
  features: vi.fn(),
  workspace: vi.fn(),
  read: vi.fn<(path: string) => Promise<object>>(),
  goals: vi.fn(),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ accessToken: "token" }),
  requireAccessToken: ({ accessToken }: { accessToken: string }) => accessToken,
}));
vi.mock("~/services/root-features.server", () => ({ loadRootFeatures: mocks.features }));
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspacePicture: mocks.workspace,
  backendFetch: mocks.read,
  backendFetchAll: mocks.read,
}));
vi.mock("~/features/savings/goalActions.server", () => ({ readUserGoals: mocks.goals }));

const FEATURES: Array<FeatureKey> = ["pay", "budget", "savingsGoals", "accountsList", "splitCosts"];
const workspace = (homeLayout: Array<{ key: string }> | null = null) => ({
  userProfile: {
    country: "GB",
    monthlyTakeHome: 2400,
    enabledPages: ["budget", "splitCosts"],
    homeLayout,
  },
  accounts: [
    { id: "a", name: "Saver", type: "Saving", balance: 100 },
    { id: "b", name: "Card", type: "Credit Card", balance: 50 },
  ],
  closedAccounts: [],
  accountDetails: [],
  budgetEntries: [],
  taxRecords: [],
});
const onHome = (...keys: Array<string>) =>
  loadCardsOnHome(
    workspace(keys.map((key) => ({ key }))),
    FEATURES,
    "token",
    new AbortController().signal,
  );
const all = async () => {
  const path = "https://app.example/app/home-cards";
  const response = await loadHomeExtraCards({
    request: new Request(path),
    url: new URL(path),
    pattern: "/app/home-cards",
    params: {},
    context: new RouterContextProvider(),
  });
  const answer = await response.text();
  return { response, items: [...answer.matchAll(/"item":"([^"]+)"/g)].map(([, item]) => item) };
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.features.mockResolvedValue(FEATURES);
  mocks.workspace.mockResolvedValue(workspace());
  mocks.goals.mockResolvedValue([]);
  mocks.read.mockResolvedValue({
    groups: [{ id: "g", name: "Lisbon trip", currency: "GBP", yourBalance: 52 }],
  });
});

describe("loadCardsOnHome", () => {
  it("reads nothing more when no card was added", async () => {
    expect(await onHome("debt", "chart:pie")).toEqual([]);
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.goals).not.toHaveBeenCalled();
  });

  it("reads only what the added cards need, and links each to its page", async () => {
    const cards = await onHome("groupExpenses", "account:a");
    expect(cards.map(({ item, link }) => [item, link.to])).toEqual([
      ["groupExpenses", "/app/split-costs"],
      ["account:a", "/app/accounts/a"],
    ]);
    expect(mocks.read.mock.calls.map(([path]) => path)).toEqual(["/split-groups"]);
    expect(mocks.goals).not.toHaveBeenCalled();
  });

  it("leaves out a card that could not be read, an account that has gone and a closed area", async () => {
    mocks.read.mockRejectedValue(new Error("offline"));
    expect(await onHome("groupExpenses", "account:gone", "business")).toEqual([]);
  });
});

describe("loadHomeExtraCards", () => {
  it("offers every card with figures and every account, never stored by a browser or a proxy", async () => {
    const { response, items } = await all();
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(items).toEqual(expect.arrayContaining(["groupExpenses", "account:a", "account:b"]));
    expect(items).not.toContain("goals");
    expect(items).not.toContain("business");
  });

  it("offers no group card to someone who has turned groups off", async () => {
    mocks.workspace.mockResolvedValue({
      ...workspace(),
      userProfile: { ...workspace().userProfile, enabledPages: ["budget"] },
    });
    expect((await all()).items).not.toContain("groupExpenses");
  });

  it("answers 503 when what is open to the person cannot be read", async () => {
    mocks.features.mockResolvedValue(null);
    await expect(all()).rejects.toMatchObject({ init: { status: 503 } });
  });
});

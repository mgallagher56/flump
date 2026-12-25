import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { loadHomeCharts } from "./homeCharts.server";

const mocks = vi.hoisted(() => ({
  features: vi.fn(),
  entitlements: vi.fn(),
  workspace: vi.fn(),
  work: vi.fn(),
  goals: vi.fn(),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ accessToken: "token" }),
  requireAccessToken: ({ accessToken }: { accessToken: string }) => accessToken,
}));
vi.mock("~/services/root-features.server", () => ({ loadRootFeatures: mocks.features }));
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspacePicture: mocks.workspace,
  backendFetchAll: mocks.work,
}));
vi.mock("~/features/plus/plus.server", () => ({ readEntitlements: mocks.entitlements }));
vi.mock("~/features/savings/goalActions.server", () => ({ readUserGoals: mocks.goals }));
vi.mock("~/features/take-home/payHistory.server", () => ({ loadPayHistory: async () => null }));

const URL_OF_CHARTS = "https://app.example/app/home-charts";
const load = () =>
  loadHomeCharts({
    request: new Request(URL_OF_CHARTS),
    url: new URL(URL_OF_CHARTS),
    pattern: "/app/home-charts",
    params: {},
    context: new RouterContextProvider(),
  });

describe("loadHomeCharts", () => {
  beforeEach(() => {
    mocks.features.mockResolvedValue(["homeCharts", "plus", "workLog"]);
    mocks.entitlements.mockResolvedValue({ plus: true });
    mocks.goals.mockResolvedValue([]);
    mocks.work.mockResolvedValue([
      { date: "2026-12-01T00:00:00.000Z", hoursWorked: 3, amount: 90, clientName: "Acme" },
    ]);
    mocks.workspace.mockResolvedValue({
      userProfile: { country: "GB" },
      accounts: [{ id: "a", name: "Saver", type: "Saving", balance: 100 }],
      closedAccounts: [],
      accountDetails: [],
      budgetEntries: [],
      taxRecords: [],
      latestCheckInMonth: null,
    });
  });

  it("answers with the figures, never stored by a browser or a proxy", async () => {
    const response = await load();
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.canCustomise).toBe(true);
    expect(body.chartData.accounts).toEqual([{ id: "a", name: "Saver", type: "Saving" }]);
  });

  it("sends each day's hours and earnings, and no client's name", async () => {
    const body = await (await load()).json();
    expect(body.chartData.work).toEqual([{ date: "2026-12-01", hours: 3, amount: 90 }]);
    expect(JSON.stringify(body)).not.toContain("Acme");
  });

  it("sends no more of the profile than the charts read", async () => {
    mocks.workspace.mockResolvedValue({
      ...(await mocks.workspace()),
      userProfile: {
        country: "GB",
        annualSalary: 30_000,
        housingStatus: "renting",
        monthlyHousingCost: 900,
        propertyOwnershipShare: 50,
      },
    });
    const { chartData } = await (await load()).json();
    expect(chartData.facts).toMatchObject({ annualSalary: 30_000 });
    for (const key of ["housingStatus", "monthlyHousingCost", "propertyOwnershipShare"]) {
      expect(chartData.facts).not.toHaveProperty(key);
    }
  });

  it("says when the goals could not be read", async () => {
    mocks.goals.mockResolvedValue(null);
    expect((await (await load()).json()).chartData.goals).toBeNull();
  });

  it("is not there while the charts are switched off, or it is not known that they are on", async () => {
    for (const features of [["plus"], null]) {
      mocks.features.mockResolvedValue(features);
      await expect(load()).rejects.toMatchObject({ init: { status: 404 } });
    }
    expect(mocks.workspace).not.toHaveBeenCalled();
  });

  it("lets only people with Flump Plus choose their own charts, once Plus is on", async () => {
    mocks.entitlements.mockResolvedValue({ plus: false });
    expect((await (await load()).json()).canCustomise).toBe(false);
    mocks.features.mockResolvedValue(["homeCharts"]);
    expect((await (await load()).json()).canCustomise).toBe(true);
  });

  it("tells a work log that is off from one it could not read", async () => {
    mocks.work.mockRejectedValue(new Error("down"));
    expect((await (await load()).json()).chartData.work).toBeNull();
    mocks.work.mockClear();
    mocks.features.mockResolvedValue(["homeCharts"]);
    expect((await (await load()).json()).chartData.work).toEqual([]);
    expect(mocks.work).not.toHaveBeenCalled();
  });
});

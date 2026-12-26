import { newHomeChart } from "@flump/api-contract";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { loadHomeCharts, planHomeCharts } from "./homeCharts.server";

const mocks = vi.hoisted(() => ({
  features: vi.fn(),
  entitlements: vi.fn(),
  workspace: vi.fn(),
  work: vi.fn(),
  plan: vi.fn(),
  goals: vi.fn(),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ accessToken: "token" }),
  requireAccessToken: ({ accessToken }: { accessToken: string }) => accessToken,
}));
vi.mock("~/services/root-features.server", () => ({ loadRootFeatures: mocks.features }));
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspacePicture: mocks.workspace,
  backendFetch: mocks.plan,
  backendFetchAll: mocks.work,
}));
vi.mock("~/services/entitlements.server", () => ({ readEntitlements: mocks.entitlements }));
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

const asked = (): Array<string> =>
  [...mocks.work.mock.calls, ...mocks.plan.mock.calls].map(([path]) => String(path));
const needs = async () => {
  const { workedOut } = (await (await load()).json()).chartData;
  return { pensionPath: workedOut.pensionPath.need, invoiceMonths: workedOut.invoiceMonths.need };
};

describe("the charts that need more than Home's own rows", () => {
  beforeEach(() => {
    mocks.work.mockReset().mockRejectedValue(new Error("down"));
    mocks.plan.mockReset().mockRejectedValue(new Error("down"));
  });

  it("asks for neither the plan nor the invoices while their areas are closed", async () => {
    mocks.features.mockResolvedValue(["homeCharts"]);
    expect(await needs()).toEqual({ pensionPath: "closed", invoiceMonths: "closed" });
    expect(asked()).toEqual([]);
  });

  it("says when they could not be read, and still sends the other charts", async () => {
    mocks.features.mockResolvedValue(["homeCharts", "retirement", "workLog"]);
    mocks.workspace.mockResolvedValue({
      ...(await mocks.workspace()),
      userProfile: { country: "GB", enabledPages: ["pension", "invoicing"] },
    });
    expect(await needs()).toEqual({ pensionPath: "notRead", invoiceMonths: "notRead" });
    expect(asked()).toEqual(expect.arrayContaining(["/retirement-plan", "/invoices"]));
  });

  it("sends no client's name with the invoices", async () => {
    mocks.features.mockResolvedValue(["homeCharts", "workLog"]);
    mocks.workspace.mockResolvedValue({
      ...(await mocks.workspace()),
      userProfile: { country: "GB", enabledPages: ["invoicing"] },
    });
    mocks.work.mockImplementation(async (path: string) =>
      path === "/invoices"
        ? [
            {
              status: "issued",
              issueDate: new Date().toISOString().slice(0, 10),
              subtotal: 40,
              total: 40,
              clientName: "Acme",
            },
          ]
        : [],
    );
    const body = await (await load()).json();
    expect(body.chartData.workedOut.invoiceMonths.waiting).toBe(40);
    expect(JSON.stringify(body)).not.toContain("Acme");
  });
});

const plan = async (
  homeCharts: Array<unknown> | null,
  features: Parameters<typeof planHomeCharts>[1] = ["homeCharts", "plus"],
) =>
  planHomeCharts(
    {
      ...(await mocks.workspace()),
      userProfile: { country: "GB", homeCharts, homeDefaultCharts: null },
    },
    features,
    "token",
    new AbortController().signal,
  );

describe("planHomeCharts", () => {
  const own = { ...newHomeChart("goalMarks", "mine"), width: "full" };

  beforeEach(() => {
    mocks.entitlements.mockReset().mockResolvedValue({ plus: true });
    mocks.workspace.mockResolvedValue({
      accounts: [{ id: "a", name: "Saver", type: "Saving", balance: 100 }],
      closedAccounts: [],
      accountDetails: [],
      budgetEntries: [],
      taxRecords: [],
      latestCheckInMonth: null,
    });
  });

  it("is null while the charts are closed to this person", async () => {
    expect(await plan(null, ["plus"])).toBeNull();
  });

  it("keeps a place for each default chart that has something to draw", async () => {
    const { places } = (await plan(null)) ?? {};
    expect(places?.map(({ id, isShown }) => [id, isShown])).toEqual([
      ["pie", false],
      ["blocks", true],
      ["datesAhead", false],
    ]);
    // No charts of their own, so whether they have Flump Plus is not asked.
    expect(mocks.entitlements).not.toHaveBeenCalled();
  });

  it("keeps the place and width of a chart of the person's own, with Flump Plus", async () => {
    expect(await plan([own])).toEqual({ places: [{ id: "mine", width: "full", isShown: true }] });
  });

  it.each([
    ["without Flump Plus", () => mocks.entitlements.mockResolvedValue({ plus: false })],
    ["when that cannot be read", () => mocks.entitlements.mockRejectedValue(new Error("down"))],
  ])("goes back to the default charts %s", async (_, set) => {
    set();
    expect((await plan([own]))?.places.map(({ id }) => id)).toEqual([
      "pie",
      "blocks",
      "datesAhead",
    ]);
  });
});

import { buildFinancialPicture, financialPictureInputFromRows } from "@flump/finance-engine";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the loader needs the real `data`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const loadWorkspacePicture = vi.fn<(args: LoaderFunctionArgs) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspacePicture: (...a: Parameters<typeof loadWorkspacePicture>) =>
    loadWorkspacePicture(...a),
  backendFetch: vi.fn(),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: vi.fn().mockResolvedValue({ user: { id: "u1" }, accessToken: "token" }),
  requireAccessToken: vi.fn(),
}));
vi.mock("~/features/savings/goalActions.server", () => ({
  isGoalIntent: () => false,
  loadUserGoals: vi.fn().mockResolvedValue([]),
  runGoalIntent: vi.fn(),
}));

import { loader } from "./app.savings";

const ACCOUNTS = [
  { id: "cur", name: "Current account", type: "Current", balance: 6000 },
  { id: "sav", name: "Easy access", type: "Saving", balance: 3000 },
];
const RENT = { id: "b1", name: "Rent", category: "housing", amount: 1000, isEssential: true };

/** The saved breathing room choice these tests set on the profile. */
interface ProfileRow {
  country?: string;
  annualSalary?: number;
  breathingRoomExcludedAccountIds?: Array<string>;
}

/** The shared loader's rows with the picture the engine builds from them. */
const workspace = (profile: ProfileRow, budgetEntries: Array<typeof RENT>) => {
  const rows = {
    accounts: ACCOUNTS,
    closedAccounts: [],
    accountDetails: [],
    budgetEntries,
    taxRecords: [],
  };
  const picture = buildFinancialPicture(financialPictureInputFromRows({ ...rows, profile }));
  return { ...rows, user: { id: "u1" }, userProfile: profile, picture };
};

const loaded = async () => {
  const request = new Request("http://localhost/app/savings");
  const result = await loader({
    request,
    url: new URL(request.url),
    pattern: "/app/savings",
    params: {},
    context: new RouterContextProvider(),
  });
  return result.data;
};
const breathingRoom = async () => (await loaded()).breathingRoomMonths;

describe("app.savings loader: breathing room as Budget shows it (owner answer 2C)", () => {
  beforeEach(() => loadWorkspacePicture.mockReset());

  it("sends the engine's figure: (6,000 + 3,000) / 1,000 = 9 months", async () => {
    loadWorkspacePicture.mockResolvedValue(workspace({}, [RENT]));
    expect(await breathingRoom()).toBe(9);
  });

  it("keeps the saved choices: without the savings account, 6,000 / 1,000 = 6 months", async () => {
    loadWorkspacePicture.mockResolvedValue(
      workspace({ breathingRoomExcludedAccountIds: ["sav"] }, [RENT]),
    );
    expect(await breathingRoom()).toBe(6);
  });

  it("sends null with no essential spending to cover", async () => {
    loadWorkspacePicture.mockResolvedValue(workspace({}, []));
    expect(await breathingRoom()).toBeNull();
  });
});

describe("app.savings loader: the tax year's allowances", () => {
  // A fixed day in 2026/27: the records below are dated in it.
  beforeEach(() => {
    loadWorkspacePicture.mockReset();
    vi.useFakeTimers({ now: new Date("2026-12-22T12:00:00Z"), toFake: ["Date"] });
  });
  afterEach(() => vi.useRealTimers());

  const INTEREST = {
    id: "t1",
    name: "Easy access interest",
    type: "income",
    source: "savings",
    category: "savings_interest",
    amount: 600,
    frequency: "one-off",
    date: "2026-06-01",
  };
  const load = async (profile: ProfileRow) => {
    loadWorkspacePicture.mockResolvedValue({ ...workspace(profile, []), taxRecords: [INTEREST] });
    return loaded();
  };

  it("works them out from the saved pay and tax records, and keeps the records on the server", async () => {
    // Basic rate at £30,000, so £600 of the £1,000 allowance.
    const sent = await load({ annualSalary: 30_000 });
    expect(sent.taxAllowances?.savingsInterest).toMatchObject({ allowance: 1000, used: 600 });
    expect(sent).not.toHaveProperty("taxRecords");
  });

  it("counts the accounts closed this tax year, so an ISA's amount is not known", async () => {
    const closedAccounts = [
      { id: "old", name: "Old ISA", type: "Saving", balance: 0, closedOn: "2026-10-14" },
    ];
    loadWorkspacePicture.mockResolvedValue({ ...workspace({}, []), closedAccounts });
    expect((await loaded()).taxAllowances?.isa).toMatchObject({
      used: null,
      closedThisTaxYear: true,
    });
  });

  it("sends none outside the UK", async () => {
    expect((await load({ annualSalary: 30_000, country: "IE" })).taxAllowances).toBeNull();
  });
});

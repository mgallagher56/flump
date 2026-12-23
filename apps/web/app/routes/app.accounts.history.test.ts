import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { WorkspaceSnapshot } from "~/services/backend-client.server";

const loadWorkspaceSnapshot =
  vi.fn<
    (
      args: LoaderFunctionArgs,
      options?: { includeBudget?: boolean; includeCheckIns?: boolean },
    ) => Promise<Partial<WorkspaceSnapshot>>
  >();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspaceSnapshot: async (...a: Parameters<typeof loadWorkspaceSnapshot>) => ({
    closedAccounts: [],
    ...(await loadWorkspaceSnapshot(...a)),
  }),
}));

const routeArgs = (url: string): LoaderFunctionArgs => {
  const request = new Request(url);
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};

const { loader } = await import("./app.accounts.history");

const args = routeArgs("http://app.test/app/accounts/history");
const accounts = [{ id: "a1", name: "Easy access", type: "Saving", balance: 3000 }];

async function run() {
  const res = await loader(args);
  return res.data;
}

describe("app.accounts.history loader", () => {
  beforeEach(() => loadWorkspaceSnapshot.mockReset());

  it("returns saved accounts, history and the London month, and no budget figures", async () => {
    loadWorkspaceSnapshot.mockResolvedValue({
      accounts,
      accountDetails: [{ accountId: "a1", year: 2026, month: 10, value: 3000 }],
      budgetEntries: [],
    });
    const data = await run();
    expect(loadWorkspaceSnapshot).toHaveBeenCalledWith(args, { includeCheckIns: true });
    expect(data.currentMonth).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    expect(data.accounts).toEqual(accounts);
    expect(data.accountDetails).toEqual([{ accountId: "a1", year: 2026, month: 10, value: 3000 }]);
    // Breathing room belongs to Budget now (E16 PR 5).
    expect(data).not.toHaveProperty("monthsOfCover");
    expect(data).not.toHaveProperty("monthlySurplus");
  });

  it("adds the accounts closed since, after the open ones, so their past months still count", async () => {
    const closed = { id: "a2", name: "Old", type: "Saving", balance: 0, closedOn: "2026-12-22" };
    loadWorkspaceSnapshot.mockResolvedValue({
      accounts,
      closedAccounts: [closed],
      accountDetails: [],
    });
    expect((await run()).accounts).toEqual([...accounts, closed]);
  });

  it("passes the user's net worth choices, and the defaults when the profile has none", async () => {
    loadWorkspaceSnapshot.mockResolvedValue({
      accounts,
      accountDetails: [],
      userProfile: { netWorthCountsProperty: false, netWorthCountsStudentLoan: true },
    });
    expect((await run()).basis).toEqual({
      countProperty: false,
      countStudentLoan: true,
      countPension: false,
    });

    loadWorkspaceSnapshot.mockResolvedValue({ accounts, accountDetails: [], userProfile: null });
    expect((await run()).basis).toEqual({
      countProperty: true,
      countStudentLoan: false,
      countPension: false,
    });
  });

  it("passes the latest completed check-in month, and null when there is none or it is unknown (CH-3)", async () => {
    loadWorkspaceSnapshot.mockResolvedValue({
      accounts,
      accountDetails: [],
      latestCheckInMonth: "2026-10",
    });
    expect((await run()).lastCheckInMonth).toBe("2026-10");
    loadWorkspaceSnapshot.mockResolvedValue({ accounts, accountDetails: [] });
    expect((await run()).lastCheckInMonth).toBeNull();
  });
});

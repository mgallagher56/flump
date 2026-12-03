import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const loadWorkspaceSnapshot = vi.fn();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspaceSnapshot: (...a: Array<unknown>) => loadWorkspaceSnapshot(...a),
}));

const { loader } = await import("./app.accounts.history");

const args = { request: new Request("http://app.test/app/accounts/history"), params: {} } as never;
const accounts = [{ id: "a1", name: "Easy access", type: "Saving", balance: 3000 }];

async function run() {
  const res = (await loader(args)) as unknown as { data: Record<string, unknown> };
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
    expect(data.accounts).toBe(accounts);
    expect(data.accountDetails).toEqual([{ accountId: "a1", year: 2026, month: 10, value: 3000 }]);
    // Breathing room belongs to Budget now (E16 PR 5).
    expect(data).not.toHaveProperty("monthsOfCover");
    expect(data).not.toHaveProperty("monthlySurplus");
  });

  it("passes the user's net worth choices, and the defaults when the profile has none", async () => {
    loadWorkspaceSnapshot.mockResolvedValue({
      accounts,
      accountDetails: [],
      userProfile: { netWorthCountsProperty: false, netWorthCountsStudentLoan: true },
    });
    expect((await run()).basis).toEqual({ countProperty: false, countStudentLoan: true });

    loadWorkspaceSnapshot.mockResolvedValue({ accounts, accountDetails: [], userProfile: null });
    expect((await run()).basis).toEqual({ countProperty: true, countStudentLoan: false });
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

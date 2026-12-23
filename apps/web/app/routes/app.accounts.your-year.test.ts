import { RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import type { WorkspaceSnapshot } from "~/services/backend-client.server";

const loadWorkspaceSnapshot =
  vi.fn<
    (
      args: LoaderFunctionArgs,
      options?: { includeCheckIns?: boolean },
    ) => Promise<Partial<WorkspaceSnapshot>>
  >();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspaceSnapshot: (args: LoaderFunctionArgs, options?: { includeCheckIns?: boolean }) =>
    loadWorkspaceSnapshot(args, options),
}));
const { loader } = await import("./app.accounts.your-year");

const accounts = [{ id: "a1", name: "Easy access", type: "Saving", balance: 3000 }];
const closedAccounts = [
  { id: "a2", name: "Old card", type: "Credit Card", balance: 0, closedOn: "2026-10-14" },
];
const accountDetails = [{ accountId: "a1", year: 2026, month: 10, value: 3000 }];

const load = async (latestCheckInMonth?: string | null) => {
  loadWorkspaceSnapshot.mockResolvedValue({
    accounts,
    closedAccounts,
    accountDetails,
    budgetEntries: [],
    userProfile: null,
    latestCheckInMonth,
  });
  const request = new Request("http://app.test/app/accounts/your-year");
  const result = await loader({
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  });
  return result.data;
};

it("gives the page saved balances, the month and whether its check-in is done, nothing else", async () => {
  expect(await load(londonMonth())).toEqual({
    // The closed ones too: their past months still count.
    accounts: [...accounts, ...closedAccounts],
    accountDetails,
    checkedIn: true,
    currentMonth: expect.stringMatching(/^\d{4}-(0[1-9]|1[0-2])$/),
  });
  // The check-ins are read only when asked for.
  expect(loadWorkspaceSnapshot).toHaveBeenLastCalledWith(expect.anything(), {
    includeCheckIns: true,
  });
});

it.each([
  ["an earlier month's check-in", "2020-01"],
  ["no check-in ever", null],
  ["a failed read", undefined],
])("counts this month as not done after %s", async (_name, latest) => {
  expect((await load(latest)).checkedIn).toBe(false);
});

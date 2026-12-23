import { RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import type { WorkspaceSnapshot } from "~/services/backend-client.server";

const loadWorkspaceSnapshot =
  vi.fn<(args: LoaderFunctionArgs) => Promise<Partial<WorkspaceSnapshot>>>();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspaceSnapshot: (args: LoaderFunctionArgs) => loadWorkspaceSnapshot(args),
}));
const { loader } = await import("./app.accounts.your-year");

it("gives the page saved balances and the month, nothing else", async () => {
  const accounts = [{ id: "a1", name: "Easy access", type: "Saving", balance: 3000 }];
  const closedAccounts = [
    { id: "a2", name: "Old card", type: "Credit Card", balance: 0, closedOn: "2026-10-14" },
  ];
  const accountDetails = [{ accountId: "a1", year: 2026, month: 10, value: 3000 }];
  loadWorkspaceSnapshot.mockResolvedValue({
    accounts,
    closedAccounts,
    accountDetails,
    budgetEntries: [],
    userProfile: null,
  });
  const request = new Request("http://app.test/app/accounts/your-year");
  const result = await loader({
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  });
  expect(result.data).toEqual({
    // The closed ones too: their past months still count.
    accounts: [...accounts, ...closedAccounts],
    accountDetails,
    currentMonth: expect.stringMatching(/^\d{4}-(0[1-9]|1[0-2])$/),
  });
});

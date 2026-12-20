import { etagFor } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import type { VerifiedToken } from "../../auth/token-verifier.js";
import type { InMemoryDataSet } from "../../provider/in-memory.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient, TEST_TOKEN, SHOW_DETAILS } from "../../testing/client.js";
import type { ToolArguments } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { listAccountsResult } from "./listAccounts.js";
import { listBalancesResult } from "./listBalances.js";
import { listSavingsGoalsResult } from "./listSavingsGoals.js";

const FULL: VerifiedToken = {
  ...TEST_TOKEN,
  scopes: ["mcp:read:full", "write:stage"],
  anonymizeInstitutions: false,
};

const UPDATED = "2026-11-02T10:15:30.123Z";
const ACC = "8a7b6c5d-0000-4000-8000-0000000000a1";
const OTHER = "8a7b6c5d-0000-4000-8000-0000000000a2";

const data: InMemoryDataSet = {
  ...emptyUser,
  accounts: [
    { id: ACC, name: "Everyday", type: "Current", balance: 900, updatedAt: UPDATED },
    {
      id: OTHER,
      name: "Bank saver",
      type: "Saving",
      balance: 5000,
      connectionId: "conn-1",
      updatedAt: UPDATED,
    },
  ],
  accountDetails: [
    {
      id: 11,
      accountId: ACC,
      year: 2026,
      month: 1,
      value: 800,
      source: "manual",
      updatedAt: UPDATED,
    },
    { id: 12, accountId: ACC, year: 2026, month: 2, value: 900, source: "agent" },
    { id: 13, accountId: OTHER, year: 2026, month: 1, value: 5000, source: "connected" },
    { id: 14, accountId: OTHER, year: 2025, month: 12, value: 4900, source: "connected" },
  ],
  savingsGoals: [
    {
      id: "8a7b6c5d-0000-4000-8000-0000000000g1",
      accountId: OTHER,
      targetAmount: 10_000,
      targetDate: "2027-06-30",
      label: "SENTINEL_GOAL_LABEL holiday",
      updatedAt: UPDATED,
    },
  ],
};

const call = async <R extends Parameters<typeof callResult>[0]>(
  schema: R,
  name: string,
  args: ToolArguments,
  token: VerifiedToken = TEST_TOKEN,
) => {
  // A token that asks for names stands for a user who has turned on personal details.
  const dataAccess = token.anonymizeInstitutions ? undefined : SHOW_DETAILS;
  const h = await connectTestClient(data, { token, ...(dataAccess && { dataAccess }) });
  try {
    return { out: await callResult(schema, h, name, args), text: await h.callText(name, args) };
  } finally {
    await h.close();
  }
};

describe("list_balances", () => {
  const key = shortIdKey(TEST_TOKEN);

  it("lists balances in the range, oldest month first, with ids and versions", async () => {
    const { out } = await call(listBalancesResult, "list_balances", {
      fromMonth: "2026-01",
      toMonth: "2026-12",
    });
    expect(out.result.rows).toEqual([
      {
        id: shortId(key, "bal", "11"),
        version: etagFor(UPDATED),
        accountId: shortId(key, "acc", ACC),
        month: "2026-01",
        valueGbp: 800,
        source: "manual",
      },
      expect.objectContaining({ id: shortId(key, "bal", "13"), source: "connected" }),
      expect.objectContaining({ id: shortId(key, "bal", "12"), month: "2026-02" }),
    ]);
    expect(out.result).toMatchObject({ rowCount: 3, rowsTruncated: false });
  });

  it("narrows to the accounts named by their short ids", async () => {
    const { out } = await call(listBalancesResult, "list_balances", {
      fromMonth: "2025-01",
      toMonth: "2026-12",
      accountIds: [shortId(key, "acc", OTHER)],
    });
    expect(out.result.rows.map((r) => r.month)).toEqual(["2025-12", "2026-01"]);
  });

  it("refuses an account id that is not one of the user's short ids", async () => {
    const h = await connectTestClient(data);
    try {
      for (const id of [ACC, shortId(shortIdKey({ ...TEST_TOKEN, userId: "other" }), "acc", ACC)]) {
        const res = await h.client.callTool({
          name: "list_balances",
          arguments: { fromMonth: "2026-01", toMonth: "2026-02", accountIds: [id] },
        });
        expect(res.isError, id).toBe(true);
      }
    } finally {
      await h.close();
    }
  });

  it("refuses a range that runs backwards", async () => {
    const h = await connectTestClient(data);
    try {
      const res = await h.client.callTool({
        name: "list_balances",
        arguments: { fromMonth: "2026-03", toMonth: "2026-01" },
      });
      expect(res.isError).toBe(true);
    } finally {
      await h.close();
    }
  });
});

describe("list_savings_goals", () => {
  it("gives the label only to a token with full read access", async () => {
    const anon = await call(listSavingsGoalsResult, "list_savings_goals", {});
    expect(anon.text).not.toContain("SENTINEL_GOAL_LABEL");
    expect(anon.out.result.rows[0]).toEqual({
      id: shortId(shortIdKey(TEST_TOKEN), "goal", "8a7b6c5d-0000-4000-8000-0000000000g1"),
      version: etagFor(UPDATED),
      accountId: shortId(shortIdKey(TEST_TOKEN), "acc", OTHER),
      targetAmountGbp: 10_000,
      targetDate: "2027-06-30",
    });
    const full = await call(listSavingsGoalsResult, "list_savings_goals", {}, FULL);
    expect(full.out.result.rows[0]?.label).toContain("holiday");
  });
});

describe("list_accounts for stage_changes", () => {
  it("gives each account its version and whether it is bank-connected", async () => {
    const { out } = await call(listAccountsResult, "list_accounts", {});
    const key = shortIdKey(TEST_TOKEN);
    const byId = Object.fromEntries(out.result.accounts.map((a) => [a.id, a]));
    expect(byId[shortId(key, "acc", ACC)]).toMatchObject({
      version: etagFor(UPDATED),
      bankConnected: false,
    });
    expect(byId[shortId(key, "acc", OTHER)]).toMatchObject({ bankConnected: true });
  });
});

import { afterEach, describe, expect, it } from "vite-plus/test";
import { shortId, shortIdKey } from "../../short-ids.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient, TEST_TOKEN } from "../../testing/client.js";
import type { TestHarness } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { listSavingsGoalsResult } from "./listSavingsGoals.js";

const goal = (
  id: string,
  accountId: string,
  targetAmount: number | null,
  targetDate: string | null,
) => ({
  id,
  accountId,
  targetAmount,
  targetDate,
  label: null,
  updatedAt: "2026-12-01T09:00:00.000Z",
});

describe("list_savings_goals", () => {
  let h: TestHarness;
  afterEach(async () => {
    await h?.close();
  });

  it("leaves out a debt's paid-off-by month, and keeps a goal with an amount on a debt", async () => {
    h = await connectTestClient({
      ...emptyUser,
      accounts: [
        { id: "saver_1", name: "Saver", type: "Saving", balance: 500 },
        { id: "loan_1", name: "Loan", type: "Loan", balance: 1000 },
      ],
      savingsGoals: [
        goal("g-saver", "saver_1", null, "2028-01-01"),
        goal("g-payoff", "loan_1", null, "2028-01-01"),
        goal("g-older", "loan_1", 300, null),
      ],
    });
    const out = await callResult(listSavingsGoalsResult, h, "list_savings_goals");
    const key = shortIdKey(TEST_TOKEN);
    expect(out.result.rows.map((r) => r.id)).toEqual([
      shortId(key, "goal", "g-saver"),
      shortId(key, "goal", "g-older"),
    ]);
    expect(out.result.rowCount).toBe(2);
  });
});

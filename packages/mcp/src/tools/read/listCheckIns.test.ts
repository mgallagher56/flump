import { afterEach, describe, expect, it } from "vite-plus/test";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import type { TestHarness } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { listCheckInsResult } from "./listCheckIns.js";

describe("list_check_ins", () => {
  let h: TestHarness;
  afterEach(async () => {
    await h?.close();
  });

  it("lists each check-in newest first: finished or started, and the accounts with a balance for its month", async () => {
    h = await connectTestClient({
      ...emptyUser,
      accounts: [
        { id: "a1", name: "Current", type: "Current", balance: 100 },
        { id: "a2", name: "Saver", type: "Saving", balance: 200 },
      ],
      accountDetails: [
        { id: 1, accountId: "a1", year: 2026, month: 10, value: 100 },
        { id: 2, accountId: "a2", year: 2026, month: 10, value: 200 },
        { id: 3, accountId: "a1", year: 2026, month: 11, value: 120 },
      ],
      checkIns: [
        { month: "2026-10", completedAt: "2026-11-02T10:00:00.000Z" },
        { month: "2026-11", completedAt: null },
        { month: "2026-09", completedAt: "2026-10-01T08:00:00.000Z" },
      ],
    });
    const out = await callResult(listCheckInsResult, h, "list_check_ins");
    expect(out.result).toEqual({
      rows: [
        { month: "2026-11", status: "started", completedAt: null, accountsWithBalance: 1 },
        {
          month: "2026-10",
          status: "completed",
          completedAt: "2026-11-02T10:00:00.000Z",
          accountsWithBalance: 2,
        },
        {
          month: "2026-09",
          status: "completed",
          completedAt: "2026-10-01T08:00:00.000Z",
          accountsWithBalance: 0,
        },
      ],
      rowCount: 3,
      // November is started, not finished: the latest finished month is October.
      latestCompletedMonth: "2026-10",
    });
  });

  it("has no rows and no finished month for a user who never checked in", async () => {
    h = await connectTestClient(emptyUser);
    const out = await callResult(listCheckInsResult, h, "list_check_ins");
    expect(out.result).toEqual({ rows: [], rowCount: 0, latestCompletedMonth: null });
  });
});

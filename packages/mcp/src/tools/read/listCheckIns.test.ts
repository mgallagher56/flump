import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import type { TestHarness } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { listCheckInsResult } from "./listCheckIns.js";

describe("list_check_ins", () => {
  let h: TestHarness;
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-11-20T12:00:00Z"), toFake: ["Date"] });
  });
  afterEach(async () => {
    vi.useRealTimers();
    await h?.close();
  });

  it("lists each check-in newest first: finished or started, and the accounts with a balance for its month", async () => {
    h = await connectTestClient({
      ...emptyUser,
      accounts: [
        { id: "a1", name: "Current", type: "Current", balance: 100 },
        { id: "a2", name: "Saver", type: "Saving", balance: 200 },
        { id: "a3", name: "Bank", type: "Current", balance: 50, connectionId: "c1" },
      ],
      checkInDay: 25,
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
      thisMonth: {
        month: "2026-11",
        completed: false,
        due: false,
        nextDate: "2026-11-25",
        checkInDay: 25,
        accountsToRecord: [
          {
            id: expect.stringMatching(/^acc_/),
            label: "Saving Account #1",
            isJoint: false,
            savedBalance: 200,
          },
        ],
        accountsToRecordCount: 1,
      },
    });
  });

  it("has no rows and no finished month for a user who never checked in", async () => {
    h = await connectTestClient(emptyUser);
    const out = await callResult(listCheckInsResult, h, "list_check_ins");
    expect(out.result).toEqual({
      rows: [],
      rowCount: 0,
      latestCompletedMonth: null,
      thisMonth: {
        month: "2026-11",
        completed: false,
        due: false,
        nextDate: "2026-12-01",
        checkInDay: null,
        accountsToRecord: [],
        accountsToRecordCount: 0,
      },
    });
  });

  it("is due from the chosen day, and gives a joint debt's whole balance as stored", async () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    h = await connectTestClient({
      ...emptyUser,
      accounts: [
        {
          id: "a1",
          name: "Loan",
          type: "Loan",
          balance: "-1500.50",
          ownership: "joint",
          sharePercent: 50,
        },
        { id: "a2", name: "Old", type: "Saving", balance: 0, closedOn: "2026-11-02" },
      ],
      checkIns: [{ month: "2026-10", completedAt: "2026-11-02T10:00:00.000Z" }],
      checkInDay: 25,
    });
    const { result } = await callResult(listCheckInsResult, h, "list_check_ins");
    expect(result.thisMonth).toMatchObject({
      due: true,
      nextDate: "2026-12-25",
      accountsToRecord: [{ label: "Debt Account #1", isJoint: true, savedBalance: -1500.5 }],
      accountsToRecordCount: 1,
    });
  });

  it("is done once this month is finished, on the London calendar", async () => {
    vi.setSystemTime(new Date("2026-06-30T23:30:00Z"));
    h = await connectTestClient({
      ...emptyUser,
      accounts: [{ id: "a1", name: "Current", type: "Current", balance: 1 }],
      checkIns: [{ month: "2026-07", completedAt: "2026-06-30T23:20:00.000Z" }],
    });
    const { result } = await callResult(listCheckInsResult, h, "list_check_ins");
    expect(result.thisMonth).toMatchObject({
      month: "2026-07",
      completed: true,
      due: false,
      nextDate: "2026-08-01",
    });
  });
});

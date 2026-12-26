import { afterEach, describe, expect, it } from "vite-plus/test";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import type { TestHarness } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import type { McpPayHistoryEntry } from "../../types.js";
import { getPayHistoryResult } from "./getPayHistory.js";

const payHistory: ReadonlyArray<McpPayHistoryEntry> = [
  { startMonth: null, kind: "salary", amount: 41_000, current: false },
  { startMonth: "2025-04", kind: "take_home", amount: 2750.5, current: false },
  { startMonth: "2026-09", kind: "salary", amount: 46_500, current: true },
];

describe("get_pay_history", () => {
  let h: TestHarness;
  afterEach(async () => {
    await h?.close();
  });

  it("gives each change of pay in order, and no id to change one by", async () => {
    h = await connectTestClient({ ...emptyUser, payHistory });
    const out = await callResult(getPayHistoryResult, h, "get_pay_history");
    expect(out.result).toEqual({
      rows: [
        { fromMonth: null, kind: "salary", amountGbp: 41_000, current: false },
        { fromMonth: "2025-04", kind: "take_home", amountGbp: 2750.5, current: false },
        { fromMonth: "2026-09", kind: "salary", amountGbp: 46_500, current: true },
      ],
    });
  });

  it("gives only take-home pay outside the UK", async () => {
    h = await connectTestClient({ ...emptyUser, payHistory }, { ukRules: false });
    const out = await callResult(getPayHistoryResult, h, "get_pay_history");
    expect(out.result.rows.map(({ kind }) => kind)).toEqual(["take_home"]);
  });

  it("is not offered while Income and profile details is not shared", async () => {
    h = await connectTestClient(
      { ...emptyUser, payHistory },
      { dataAccess: { dataSets: ["accounts", "budget"], showPersonalDetails: true } },
    );
    const { tools } = await h.client.listTools();
    expect(tools.map(({ name }) => name)).not.toContain("get_pay_history");
  });
});

import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { AgentUpdateProfileFinanceRequest } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";

const ROOT = resolve(__dirname, "../../../../..");
const namesPayHistory = /pay_history|pay-history|payHistory|PayHistory/;

const sourcesNaming = (directory: string): Array<string> =>
  readdirSync(join(ROOT, directory), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.includes("node_modules"))
    .filter((file) => namesPayHistory.test(readFileSync(join(ROOT, directory, file), "utf8")));

describe("the pay history is the person's alone", () => {
  it.each([
    "packages/mcp/src",
    "apps/backend/src/modules/agent",
    "apps/backend/src/modules/ask",
    "apps/backend/src/modules/household",
  ])("%s never reads it", (directory) => {
    expect(sourcesNaming(directory)).toEqual([]);
  });

  it("an agent's profile edit cannot date a change of pay or call it a correction", () => {
    expect(AgentUpdateProfileFinanceRequest.safeParse({ annualSalary: 30_000 }).success).toBe(true);
    for (const field of [{ payPaidFrom: "2026-04" }, { payCorrection: true }]) {
      expect(
        AgentUpdateProfileFinanceRequest.safeParse({ annualSalary: 30_000, ...field }).success,
      ).toBe(false);
    }
  });
});

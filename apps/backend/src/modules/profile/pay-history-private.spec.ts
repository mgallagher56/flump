import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { AgentUpdateProfileFinanceRequest } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";

const ROOT = resolve(__dirname, "../../../../..");
const takesPay = (field: object) =>
  AgentUpdateProfileFinanceRequest.safeParse({ annualSalary: 30_000, ...field }).success;
const namesPayHistory = /pay_history|pay-history|payHistory|PayHistory/;

const sourcesNaming = (directory: string): Array<string> =>
  readdirSync(join(ROOT, directory), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.includes("node_modules"))
    .filter((file) => namesPayHistory.test(readFileSync(join(ROOT, directory, file), "utf8")));

describe("the pay history is the person's alone", () => {
  it.each(["apps/backend/src/modules/ask", "apps/backend/src/modules/household"])(
    "%s never reads it",
    (directory) => {
      expect(sourcesNaming(directory)).toEqual([]);
    },
  );

  it.each([
    ["packages/mcp/src/tools", ["read/getPayHistory.ts", "read/index.ts"]],
    ["apps/backend/src/modules/agent", ["agent-data.service.ts", "mcp-tool-areas.ts"]],
  ])("only the one tool made for it reads it in %s", (directory, files) => {
    const sources = sourcesNaming(directory).filter((file) => !/\.(test|spec)\.ts$/.test(file));
    expect(new Set(sources)).toEqual(new Set(files));
  });

  it("an agent's profile edit can date a change of pay, but never call it a correction", () => {
    expect(takesPay({ payPaidFrom: "2026-04" })).toBe(true);
    expect(takesPay({ payPaidFrom: "1949-12" })).toBe(false);
    expect(takesPay({ payCorrection: true })).toBe(false);
  });
});

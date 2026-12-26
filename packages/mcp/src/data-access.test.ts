import { AI_DATA_SETS, CHANGE_KINDS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { PROMPT_SCOPES, TOOL_SCOPES } from "./auth/scopes.js";
import {
  allDataSets,
  changeKindDataSet,
  dataSetOn,
  isBorrowingRate,
  isPromptInDataAccess,
  isToolInDataAccess,
  MCP_PROMPT_DATA_SETS,
  MCP_TOOL_DATA_SETS,
  NO_DATA_ACCESS,
  notSharedMissing,
  toolDataSet,
} from "./data-access.js";
import { FLUMP_TOOLS } from "./server.js";
import { callResult } from "./testing/call-result.js";
import { connectTestClient, SHOW_DETAILS, TEST_TOKEN } from "./testing/client.js";
import type { TestHarness } from "./testing/client.js";
import { mixedAccountsWithHistory } from "./testing/personas.js";
import { getFinancialSnapshotResult } from "./tools/read/getFinancialSnapshot.js";
import { getProfileAndPlanResult } from "./tools/read/getProfileAndPlan.js";
import { listAccountsResult } from "./tools/read/listAccounts.js";

const access = (dataSets: ReadonlyArray<AiDataSet>, showPersonalDetails = false) => ({
  dataSets,
  showPersonalDetails,
});

describe("the tool to data set map (fail closed)", () => {
  it("gives every registered tool and every scoped tool a data set", () => {
    const registered = FLUMP_TOOLS.map((t) => t.name).sort();
    expect(Object.keys(MCP_TOOL_DATA_SETS).sort()).toEqual(registered);
    expect(Object.keys(TOOL_SCOPES).sort()).toEqual(registered);
    for (const name of registered) {
      expect(toolDataSet(name), name).toBeDefined();
    }
  });

  it("gives every prompt a data set", () => {
    expect(Object.keys(MCP_PROMPT_DATA_SETS).sort()).toEqual(Object.keys(PROMPT_SCOPES).sort());
  });

  it("maps each tool the owner's way", () => {
    expect(MCP_TOOL_DATA_SETS).toMatchObject({
      get_financial_snapshot: "accounts",
      get_debt_overview: "debt",
      get_tax_year_position: "selfAssessment",
      list_invoices: "workLog",
      get_retirement_picture: "retirement",
      get_profile_and_plan: "profile",
      stage_import: "accounts",
    });
  });

  it("denies a tool or prompt it does not know, whatever is shared", () => {
    const everything = allDataSets(true);
    expect(toolDataSet("not_a_tool")).toBeUndefined();
    expect(isToolInDataAccess(everything, "not_a_tool")).toBe(false);
    expect(isPromptInDataAccess(everything, "not-a-prompt")).toBe(false);
  });

  it("gives every change kind the contract's set", () => {
    for (const kind of CHANGE_KINDS) {
      expect(AI_DATA_SETS, kind).toContain(changeKindDataSet(kind));
    }
  });
});

describe("isToolInDataAccess", () => {
  it("keeps a tool only while its own set is on", () => {
    expect(isToolInDataAccess(access(["budget"]), "get_budget_summary")).toBe(true);
    expect(isToolInDataAccess(access(["accounts"]), "get_budget_summary")).toBe(false);
    expect(isToolInDataAccess(NO_DATA_ACCESS, "list_accounts")).toBe(false);
  });

  it("keeps the staging tools while any set that takes changes is on", () => {
    // Debt takes paid-off-by months (debt_payoff_goal), so it keeps them on its own too.
    expect(isToolInDataAccess(access(["debt"]), "stage_changes")).toBe(true);
    expect(isToolInDataAccess(access(["debt"]), "get_import_status")).toBe(true);
    expect(isToolInDataAccess(NO_DATA_ACCESS, "stage_changes")).toBe(false);
    expect(isToolInDataAccess(access(["debt", "profile"]), "stage_changes")).toBe(true);
    expect(isToolInDataAccess(access(["workLog"]), "get_import_status")).toBe(true);
    // stage_import adds accounts and balances, so it needs the accounts set itself.
    expect(isToolInDataAccess(access(["workLog"]), "stage_import")).toBe(false);
    expect(isToolInDataAccess(access(["accounts"]), "stage_import")).toBe(true);
  });

  it("keeps the import prompts with the accounts set only", () => {
    expect(isPromptInDataAccess(access(["accounts"]), "import-spreadsheet")).toBe(true);
    expect(isPromptInDataAccess(access(["accounts"]), "set-up-from-spreadsheet")).toBe(true);
    expect(isPromptInDataAccess(access(["budget"]), "set-up-from-spreadsheet")).toBe(false);
    expect(isPromptInDataAccess(access(["budget"]), "monthly-check-in")).toBe(false);
  });

  it("dataSetOn reads a context with no data access as nothing shared", () => {
    expect(dataSetOn({}, "budget")).toBe(false);
    expect(dataSetOn({ dataAccess: access(["budget"]) }, "budget")).toBe(true);
    expect(dataSetOn({ dataAccess: access(["budget"]) }, "profile")).toBe(false);
  });

  it("names the set in the missing[] entry, without pressing the user", () => {
    const entry = notSharedMissing("budget", "monthlyIncomeGbp");
    expect(entry.field).toBe("monthlyIncomeGbp");
    expect(entry.why).toContain('"Budget"');
    // The section's name on web (Settings > Connect AI) and phone (Connect AI).
    expect(entry.askUser).toBe(
      'Would you like to share "Budget" with AI? You can turn it on in Flump, in Connect AI under "What AI can use".',
    );
  });
});

const toolNames = async (harness: TestHarness) =>
  (await harness.client.listTools()).tools.map((t) => t.name).sort();

describe("through the MCP server", () => {
  let h: TestHarness | undefined;
  afterEach(async () => {
    await h?.close();
    h = undefined;
  });

  it("lists only the tools of the sets that are on", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, {
      dataAccess: access(["budget", "debt"]),
    });
    expect(await toolNames(h)).toEqual(
      [
        "get_budget_summary",
        "get_debt_overview",
        "get_import_status",
        "get_year_plan",
        "list_budget_entries",
        "stage_changes",
      ].sort(),
    );
    // The import prompts go with the accounts set, which is off: with none registered the server
    // has no prompts/list at all.
    await expect(h.client.listPrompts()).rejects.toThrow(/Method not found/);
    // The schema resource holds no user data and stays.
    expect((await h.client.listResources()).resources.map((r) => r.name)).toEqual(["schema"]);
  });

  it("lists no data tool with nothing shared", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: NO_DATA_ACCESS });
    await expect(h.client.listTools()).rejects.toThrow(/Method not found/);
    expect((await h.client.listResources()).resources.map((r) => r.name)).toEqual(["schema"]);
  });

  it("answers a call to a tool whose set is off as an unknown tool, reading nothing", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: access(["budget"]) });
    const res = await h.callText("list_accounts");
    expect(res).toMatch(/not found/i);
    expect(h.provider.calls).toEqual([]);
  });

  it("stage_changes refuses a kind whose set is off, naming the set, and stages nothing", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: access(["budget"]) });
    const res: unknown = await h.callJson("stage_changes", {
      idempotencyKey: "data-access-key-1",
      changes: [
        {
          ref: "c1",
          kind: "budget_entry",
          action: "add",
          fields: {
            name: "Gym",
            amount: 30,
            category: "Health",
            frequency: "monthly",
            isEssential: false,
          },
        },
        {
          ref: "c2",
          kind: "work_log",
          action: "add",
          fields: { date: "2026-01-12", description: "Visit", hoursWorked: 1, hourlyRate: 40 },
        },
      ],
    });
    expect(res).toMatchObject({
      error: {
        code: "INVALID_ARGUMENT",
        field: "changes.1.kind",
        message: expect.stringContaining('"Work log and invoices"'),
      },
    });
    expect(h.imports.stagedChanges).toEqual([]);
  });

  it("stage_changes takes a kind whose set is on", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: access(["budget"]) });
    const res: unknown = await h.callJson("stage_changes", {
      idempotencyKey: "data-access-key-2",
      changes: [
        {
          ref: "c1",
          kind: "budget_entry",
          action: "add",
          fields: {
            name: "Gym",
            amount: 30,
            category: "Health",
            frequency: "monthly",
            isEssential: false,
          },
        },
      ],
    });
    expect(res).not.toHaveProperty("error");
    expect(h.imports.stagedChanges).toHaveLength(1);
  });

  it.each([
    [["selfAssessment"], "tax_record", { accountId: null }, "accountId"],
    [
      ["budget", "debt"],
      "budget_entry",
      { linkKind: "savings", linkAccountId: "acc_0123456789ab" },
      "linkAccountId",
    ],
    [
      ["budget", "accounts"],
      "budget_entry",
      { linkKind: "debt", linkAccountId: "acc_0123456789ab" },
      "linkAccountId",
    ],
    [["budget", "accounts"], "budget_entry", { linkAccountId: null }, "linkAccountId"],
    [["profile"], "profile_finance", { taxPotAccountId: null }, "taxPotAccountId"],
    [["profile", "debt"], "profile_finance", { goalOrder: null }, "goalOrder"],
    [["profile", "savingsGoals"], "profile_finance", { goalOrder: null }, "goalOrder"],
  ] as const)(
    "with %j shared, stage_changes says nothing of a hidden link (%s %j)",
    async (sets, kind, fields, field) => {
      h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: access([...sets]) });
      const id = kind === "profile_finance" ? undefined : "tax_0123456789ab";
      const change = { ref: "e", kind, action: "edit", id, version: "v" };
      const answer: unknown = await h.callJson("stage_changes", {
        idempotencyKey: "hidden-link-1",
        changes: [{ ...change, fields }],
      });
      expect(answer).toMatchObject({
        error: { code: "INVALID_ARGUMENT", field: `changes.0.fields.${field}` },
      });
      expect(h.imports.stagedChanges).toEqual([]);
    },
  );

  it("puts the hours log with the profile, check-ins with accounts, and paid-off-by months with debt", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: access(["debt"]) });
    // Debt alone takes paid-off-by months, so the staging tools stay; the hours log and the
    // check-ins do not.
    expect(await toolNames(h)).toEqual(["get_debt_overview", "get_import_status", "stage_changes"]);
    const res: unknown = await h.callJson("stage_changes", {
      idempotencyKey: "data-access-key-3",
      changes: [
        {
          ref: "g",
          kind: "debt_payoff_goal",
          action: "add",
          fields: { accountId: "loan", targetDate: "2028-01-01" },
        },
        {
          ref: "h",
          kind: "pay_hours_entry",
          action: "add",
          fields: { periodStart: "2026-11-02", periodEnd: "2026-11-08", hours: 30 },
        },
      ],
    });
    expect(res).toMatchObject({
      error: {
        code: "INVALID_ARGUMENT",
        field: "changes.1.kind",
        message: expect.stringContaining('"Income and profile details"'),
      },
    });
    expect(h.imports.stagedChanges).toEqual([]);
    await h.close();

    h = await connectTestClient(mixedAccountsWithHistory, {
      dataAccess: access(["profile", "accounts"]),
    });
    const names = await toolNames(h);
    expect(names).toContain("list_hours_log");
    expect(names).toContain("list_check_ins");
    expect(names).not.toContain("get_debt_overview");
  });

  it("hides personal details by default, even for a token that once asked for real names", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, {
      // The retired step-up: a full-read token with the stored flag off no longer reveals names.
      token: { ...TEST_TOKEN, scopes: ["mcp:read:full"], anonymizeInstitutions: false },
    });
    const e = await callResult(listAccountsResult, h, "list_accounts");
    const labels = e.result.accounts.map((a) => a.label);
    expect(labels).not.toContain("Monzo Current");
    expect(JSON.stringify(e)).not.toMatch(/Monzo|Barclays|Amex|Santander/);
    expect(h.provider.calls.every((c) => c.anonymizeInstitutions === true)).toBe(true);
  });

  it("shows personal details once the user has turned them on, even on an anonymised token", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: SHOW_DETAILS });
    const e = await callResult(listAccountsResult, h, "list_accounts");
    expect(e.result.accounts.map((a) => a.label)).toContain("Monzo Current");
  });

  it("get_financial_snapshot nulls the budget figures while the budget is not shared", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: access(["accounts"]) });
    const off = await callResult(getFinancialSnapshotResult, h, "get_financial_snapshot");
    expect(off.result.monthlyIncomeGbp).toBeNull();
    expect(off.result.monthlySurplusAfterStoredMinimumsGbp).toBeNull();
    expect(off.result.monthlyEssentialSpendGbp).toBeNull();
    expect(off.result.emergencyRunwayMonths).toBeNull();
    expect(off.missing.map((m) => m.field)).toContain(
      "monthlyIncomeGbp,monthlyEssentialSpendGbp,monthlySurplusAfterStoredMinimumsGbp,emergencyRunwayMonths",
    );
    await h.close();

    h = await connectTestClient(mixedAccountsWithHistory, {
      dataAccess: access(["accounts", "budget"]),
    });
    const on = await callResult(getFinancialSnapshotResult, h, "get_financial_snapshot");
    // The persona's one income entry is £3,200 a month.
    expect(on.result.monthlyIncomeGbp).toBe(3200);
    // The balances are the accounts set's own and do not change with the budget switch.
    expect(on.result.netWorthGbp).toBe(off.result.netWorthGbp);
  });

  it("get_profile_and_plan leaves out the retirement plan while retirement is not shared", async () => {
    h = await connectTestClient(mixedAccountsWithHistory, { dataAccess: access(["profile"]) });
    const off = await callResult(getProfileAndPlanResult, h, "get_profile_and_plan");
    expect(off.result.retirementPlan).toBeNull();
    expect(off.missing).toEqual([notSharedMissing("retirement", "retirementPlan")]);
    await h.close();

    h = await connectTestClient(mixedAccountsWithHistory, {
      dataAccess: access(["profile", "retirement"]),
    });
    const on = await callResult(getProfileAndPlanResult, h, "get_profile_and_plan");
    expect(on.result.retirementPlan).not.toBeNull();
    expect(on.missing).toEqual([]);
  });
});

describe("isBorrowingRate", () => {
  it.each([
    ["cash", true],
    ["debt", true],
    ["mortgages", true],
    ["studentLoans", true],
    ["savings", false],
    ["investments", false],
    ["pensions", false],
    ["property", false],
    ["childSavings", false],
    ["other", false],
  ] as const)("the rate on %s is what borrowing costs: %s", (category, expected) => {
    expect(isBorrowingRate(category)).toBe(expected);
  });
});

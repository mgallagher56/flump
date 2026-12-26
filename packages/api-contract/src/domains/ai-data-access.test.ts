import { describe, expect, it } from "vite-plus/test";
import { ERROR_CODES } from "../errors.js";
import { routes, UNCONDITIONAL_UPDATE_ROUTES } from "../manifest.js";
import { ACCOUNT_EXPORT_SECTIONS, AccountExportDocument } from "./account-export.js";
import {
  AI_DATA_SET_AREA,
  AI_DATA_SET_NAME,
  AI_DATA_SETS,
  AI_DATA_SETS_WITH_CHANGES,
  aiDataSetDescription,
  AiDataAccessResponse,
  CHANGE_KIND_DATA_SET,
  isAiDataSet,
  offeredAiDataSets,
  UpdateAiDataAccessRequest,
} from "./ai-data-access.js";
import { CHANGE_KINDS } from "./imports.js";
import { ContextPackResponse } from "./mcp-tokens.js";

describe("AI data sets", () => {
  it("names every set once, in the settings order", () => {
    expect(Object.keys(AI_DATA_SET_NAME)).toEqual([...AI_DATA_SETS]);
    expect(AI_DATA_SET_NAME.debt).toBe("Debt details");
    expect(AI_DATA_SET_NAME.profile).toBe("Income and profile details");
  });

  it("gives every change kind exactly one set (fail closed)", () => {
    expect(Object.keys(CHANGE_KIND_DATA_SET).sort()).toEqual([...CHANGE_KINDS].sort());
    for (const set of Object.values(CHANGE_KIND_DATA_SET)) {
      expect(isAiDataSet(set)).toBe(true);
    }
    expect(CHANGE_KIND_DATA_SET.balance).toBe("accounts");
    expect(CHANGE_KIND_DATA_SET.invoicing_settings).toBe("workLog");
  });

  it("works out which sets take changes: every set, debt through paid-off-by months", () => {
    expect([...AI_DATA_SETS_WITH_CHANGES]).toEqual([...AI_DATA_SETS]);
    expect(CHANGE_KIND_DATA_SET.debt_payoff_goal).toBe("debt");
    expect(CHANGE_KIND_DATA_SET.pay_hours_entry).toBe("profile");
  });

  it("describes every set once, in the settings order", () => {
    for (const set of AI_DATA_SETS) {
      expect(aiDataSetDescription(set, true), set).toMatch(/^[A-Z].*\.$/);
    }
    expect(aiDataSetDescription("workLog", true)).toBe(
      "Your work log, invoices and invoicing settings.",
    );
  });

  it("names the tax code in the UK only, and changes no other set's line", () => {
    expect(aiDataSetDescription("profile", true)).toBe(
      "Your income, tax code and other details from your profile. From 12 January 2027, your past pay too.",
    );
    expect(aiDataSetDescription("profile", false)).toBe(
      "Your income and other details from your profile. From 12 January 2027, your past pay too.",
    );
    for (const set of AI_DATA_SETS.filter((s) => s !== "profile")) {
      expect(aiDataSetDescription(set, false), set).toBe(aiDataSetDescription(set, true));
    }
  });

  it("puts accounts and the profile in no area, every other set in its own", () => {
    expect(Object.keys(AI_DATA_SET_AREA)).toEqual([...AI_DATA_SETS]);
    expect(AI_DATA_SET_AREA.accounts).toBeNull();
    expect(AI_DATA_SET_AREA.profile).toBeNull();
    expect(AI_DATA_SET_AREA.debt).toBe("debt");
    expect(AI_DATA_SET_AREA.workLog).toBe("workLog");
    expect(AI_DATA_SET_AREA.business).toBe("business");
  });

  it("offers a set only while its area is open, and always the sets with no area", () => {
    expect(offeredAiDataSets(() => true)).toEqual([...AI_DATA_SETS]);
    expect(offeredAiDataSets(() => false)).toEqual(["accounts", "profile"]);
    expect(offeredAiDataSets((area) => area !== "budget")).toEqual(
      AI_DATA_SETS.filter((s) => s !== "budget"),
    );
  });

  it.each([
    "budget",
    "debt",
    "selfAssessment",
    "workLog",
    "savingsGoals",
    "retirement",
    "business",
  ] as const)("stops offering %s, and nothing else, when its area is closed", (closed) => {
    const offered = offeredAiDataSets((area) => area !== closed);
    expect(offered).toHaveLength(8);
    expect(offered).not.toContain(closed);
  });

  it("isAiDataSet refuses anything not on the list", () => {
    expect(isAiDataSet("budget")).toBe(true);
    expect(isAiDataSet("calculators")).toBe(false);
    expect(isAiDataSet(1)).toBe(false);
  });
});

describe("PUT /ai-data-access body", () => {
  it("takes the whole list, the details switch and the version, in settings order", () => {
    const parsed = UpdateAiDataAccessRequest.parse({
      dataSets: ["profile", "accounts"],
      showPersonalDetails: false,
      version: 3,
    });
    expect(parsed.dataSets).toEqual(["accounts", "profile"]);
  });

  it("takes an empty list (switching everything off)", () => {
    expect(
      UpdateAiDataAccessRequest.parse({ dataSets: [], showPersonalDetails: false, version: 0 })
        .dataSets,
    ).toEqual([]);
  });

  it.each([
    ["an unknown set", { dataSets: ["calculators"], showPersonalDetails: false, version: 0 }],
    ["a repeat", { dataSets: ["budget", "budget"], showPersonalDetails: false, version: 0 }],
    ["no version", { dataSets: [], showPersonalDetails: false }],
    ["a negative version", { dataSets: [], showPersonalDetails: false, version: -1 }],
    ["a fractional version", { dataSets: [], showPersonalDetails: false, version: 1.5 }],
    ["no details switch", { dataSets: [], version: 0 }],
    ["an unknown key", { dataSets: [], showPersonalDetails: false, version: 0, all: true }],
  ])("refuses %s", (_name, body) => {
    expect(UpdateAiDataAccessRequest.safeParse(body).success).toBe(false);
  });
});

describe("AI data access routes", () => {
  it("are signed-in routes with no rollout flag, the PUT conditional", () => {
    expect(routes.aiDataAccess.get).toMatchObject({ auth: "user", path: "ai-data-access" });
    expect(routes.aiDataAccess.update).toMatchObject({
      auth: "user",
      method: "PUT",
      etag: "conditional",
    });
    expect("feature" in routes.aiDataAccess.update).toBe(false);
    expect(UNCONDITIONAL_UPDATE_ROUTES).not.toContain("aiDataAccess.update");
  });

  it("has a stable refusal code for AI features with nothing shared", () => {
    expect(ERROR_CODES).toContain("ai_data_access_required");
  });

  it("reads a never-saved choice as nothing shared", () => {
    const body = AiDataAccessResponse.parse({
      dataSets: [],
      showPersonalDetails: false,
      version: 0,
      updatedAt: null,
    });
    expect(body.dataSets).toEqual([]);
  });
});

describe("older backends", () => {
  it("a context pack without notShared reads as every part shared", () => {
    const shape = ContextPackResponse.shape.notShared;
    expect(shape.parse(undefined)).toEqual([]);
  });

  it("an export without aiDataAccess reads as null (nothing shared)", () => {
    expect(AccountExportDocument.shape.aiDataAccess.parse(undefined)).toBeNull();
    expect(Object.keys(ACCOUNT_EXPORT_SECTIONS)).toContain("aiDataAccess");
  });
});

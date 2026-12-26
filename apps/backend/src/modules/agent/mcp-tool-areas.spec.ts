import { CHANGE_KIND_FEATURE, FEATURE_KEYS } from "@flump/api-contract";
import { FLUMP_TOOLS, KIND_READ_TOOLS } from "@flump/mcp";
import { describe, expect, it } from "vite-plus/test";
import { MCP_TOOL_AREAS, mcpToolArea, mcpToolFilter } from "./mcp-tool-areas";

const NOTICE_DAY = new Date("2027-01-12T00:00:00Z");

describe("MCP_TOOL_AREAS", () => {
  it("names only tools the MCP server has", () => {
    const names = new Set(FLUMP_TOOLS.map((t) => t.name));
    for (const tool of Object.keys(MCP_TOOL_AREAS)) {
      expect(names.has(tool)).toBe(true);
    }
  });

  it("hides each change kind's read tools with the kind's own area", () => {
    // A kind refused by the server (CHANGE_KIND_FEATURE) is also refused by stage_changes before
    // staging, because its read tools go with the same area.
    const reads = new Map<string, ReadonlyArray<string>>(Object.entries(KIND_READ_TOOLS));
    for (const [kind, area] of Object.entries(CHANGE_KIND_FEATURE)) {
      const tools = reads.get(kind);
      if (area === null || tools === undefined) {
        continue;
      }
      expect(tools.some((tool) => mcpToolArea(tool) === area)).toBe(true);
    }
  });
});

describe("mcpToolFilter", () => {
  it("keeps every tool while every area is on", () => {
    const keep = mcpToolFilter(FEATURE_KEYS, NOTICE_DAY);
    expect(FLUMP_TOOLS.every((t) => keep(t.name))).toBe(true);
  });

  it("drops an off area's tools and keeps the shared ones", () => {
    const keep = mcpToolFilter(
      FEATURE_KEYS.filter((k) => k !== "workLog"),
      NOTICE_DAY,
    );
    expect(keep("list_work_log")).toBe(false);
    expect(keep("list_invoices")).toBe(false);
    expect(keep("list_accounts")).toBe(true);
    expect(keep("get_financial_snapshot")).toBe(true);
  });

  it("offers past pay from the day the notice that says so applies", () => {
    const dayBefore = mcpToolFilter(FEATURE_KEYS, new Date("2027-01-11T23:59:59Z"));
    expect(dayBefore("get_pay_history")).toBe(false);
    expect(dayBefore("get_profile_and_plan")).toBe(true);
    expect(mcpToolFilter(FEATURE_KEYS, NOTICE_DAY)("get_pay_history")).toBe(true);
    expect(mcpToolFilter(FEATURE_KEYS, new Date("2028-06-01"))("get_pay_history")).toBe(true);
  });
});

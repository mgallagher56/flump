import type { FeatureKey } from "@flump/api-contract";
import { LEGAL_PAGES, pageIn, versionInEffect } from "@flump/business-details/legal-pages";

/**
 * The AI connection tools that belong to one area, by tool name. While that area is off for the
 * caller, the tool is not registered on their MCP server: it is missing from tools/list and the
 * schema resource, and stage_changes refuses the kinds it hides. A tool not listed here reads
 * across areas (the snapshot, accounts, balances, the profile and plan, the hours log, the tax
 * year position),
 * like the shared web reads that carry no flag, and stays while Connect AI is on.
 */
export const MCP_TOOL_AREAS = {
  get_budget_summary: "budget",
  list_budget_entries: "budget",
  list_tax_records: "selfAssessment",
  list_work_log: "workLog",
  list_invoices: "workLog",
  get_retirement_picture: "retirement",
  list_savings_goals: "savingsGoals",
  get_debt_overview: "debt",
  get_balance_history: "netWorthHistory",
  list_check_ins: "checkIn",
  list_business: "business",
  get_tax_allowances: "allowances",
  get_year_plan: "yearPlan",
  get_year_history: "yourYear",
  stage_import: "imports",
  get_import_status: "imports",
  stage_changes: "imports",
} as const satisfies Readonly<Record<string, FeatureKey>>;

const AREA_BY_TOOL = new Map<string, FeatureKey>(Object.entries(MCP_TOOL_AREAS));

/** The area a tool belongs to, or undefined for a tool that reads across areas. */
export function mcpToolArea(toolName: string): FeatureKey | undefined {
  return AREA_BY_TOOL.get(toolName);
}

const TOOL_NOTICE_VERSION = new Map([["get_pay_history", "0.26"]]);

function noticeApplies(version: string, now: Date): boolean {
  const { history } = pageIn(LEGAL_PAGES, "privacy");
  const place = history.findIndex((entry) => entry.version === version);
  return place >= history.indexOf(versionInEffect("privacy", now));
}

/** The tool filter for a caller whose areas on are `enabled`. */
export function mcpToolFilter(
  enabled: ReadonlyArray<FeatureKey>,
  now: Date,
): (toolName: string) => boolean {
  const on = new Set(enabled);
  return (toolName) => {
    const area = mcpToolArea(toolName);
    const notice = TOOL_NOTICE_VERSION.get(toolName);
    return (
      (area === undefined || on.has(area)) && (notice === undefined || noticeApplies(notice, now))
    );
  };
}

import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { callResult } from "../testing/call-result.js";
import { connectTestClient } from "../testing/client.js";
import type { TestHarness } from "../testing/client.js";
import { emptyUser, mortgageAndIsa } from "../testing/personas.js";
import { getTaxYearPositionResult } from "./read/getTaxYearPosition.js";
import { listTaxRecordsResult } from "./read/listTaxRecords.js";

const TAX_YEAR_TOOLS = ["get_tax_year_position", "list_tax_records"] as const;
/** TAX_YEAR_TOOLS with each tool's `result` schema, for typed reads. */
const TAX_YEAR_RESULTS = [
  ["get_tax_year_position", getTaxYearPositionResult],
  ["list_tax_records", listTaxRecordsResult],
] as const;

describe("tax-year defaults and verification (E17-N5, re-plan PR A)", () => {
  let h: TestHarness | undefined;
  afterEach(async () => {
    vi.useRealTimers();
    await h?.close();
    h = undefined;
  });

  it("get_tax_year_position returns verification and the standard notice", async () => {
    h = await connectTestClient(mortgageAndIsa);
    const e = await callResult(getTaxYearPositionResult, h, "get_tax_year_position", {
      taxYear: "2025/26",
    });
    expect(["verified", "unverified"]).toContain(e.verification?.status);
    expect(e.verification?.detail.length).toBeGreaterThan(0);
    expect(e.notice).toMatch(/Guidance, not advice/);
  });

  it("an unsupported year is rejected by the schema enum", async () => {
    h = await connectTestClient(mortgageAndIsa);
    for (const name of TAX_YEAR_TOOLS) {
      const res = await h.client.callTool({ name, arguments: { taxYear: "2019/20" } });
      expect(res.isError, name).toBe(true);
    }
  });

  it("the default tax year rolls over on 6 April", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h = await connectTestClient(emptyUser);
    for (const [name, result] of TAX_YEAR_RESULTS) {
      vi.setSystemTime(new Date("2026-04-05T12:00:00Z"));
      const before = await callResult(result, h, name, {});
      vi.setSystemTime(new Date("2026-04-06T12:00:00Z"));
      const after = await callResult(result, h, name, {});
      expect(before.taxYear, name).toBe("2025/26");
      expect(after.taxYear, name).toBe("2026/27");
    }
  });

  it("rolls over at UK midnight: 2026-04-05T23:30Z is 6 April in BST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h = await connectTestClient(emptyUser);
    vi.setSystemTime(new Date("2026-04-05T23:30:00Z"));
    expect(
      (await callResult(getTaxYearPositionResult, h, "get_tax_year_position", {})).taxYear,
    ).toBe("2026/27");
  });

  it("schemas take their year enum from SUPPORTED_UK_TAX_YEARS", async () => {
    h = await connectTestClient(emptyUser);
    const { tools } = await h.client.listTools();
    for (const name of TAX_YEAR_TOOLS) {
      const taxYear = tools.find((t) => t.name === name)?.inputSchema.properties?.taxYear;
      const yearEnum = taxYear && "enum" in taxYear ? taxYear.enum : undefined;
      expect(yearEnum).toContain("2020/21");
      expect(yearEnum).toContain("2026/27");
    }
  });

  it("reports the provisional year 2027/28 unverified, though its vectors are signed", async () => {
    // 2027/28 rates are announced, not yet law, so the year never reads verified (ruling B).
    h = await connectTestClient(mortgageAndIsa);
    const e = await callResult(getTaxYearPositionResult, h, "get_tax_year_position", {
      taxYear: "2027/28",
    });
    expect(e.verification?.status).toBe("unverified");
  });

  it("reports every year from 2020/21 to 2026/27 verified once every one of their vectors is signed", async () => {
    // 24 Nov 2026: the Fable decider signed every vector for 2020/21 to 2026/27 (#906, #912).
    h = await connectTestClient(mortgageAndIsa);
    for (const year of [
      "2020/21",
      "2021/22",
      "2022/23",
      "2023/24",
      "2024/25",
      "2025/26",
      "2026/27",
    ]) {
      const e = await callResult(getTaxYearPositionResult, h, "get_tax_year_position", {
        taxYear: year,
      });
      expect(e.verification?.status, year).toBe("verified");
    }
  });

  it("falls back to the latest supported year, with an assumption, from 6 April 2028", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h = await connectTestClient(mortgageAndIsa);
    vi.setSystemTime(new Date("2028-04-06T12:00:00Z"));
    for (const [name, result] of TAX_YEAR_RESULTS) {
      const e = await callResult(result, h, name, {});
      expect(e.taxYear, name).toBe("2027/28");
      expect(
        e.assumptions.map((a) => a.field),
        name,
      ).toContain("taxYear");
    }
  });

  it("the legacy tax tools, prompts and context resources are gone", async () => {
    h = await connectTestClient(emptyUser);
    const names = (await h.client.listTools()).tools.map((t) => t.name);
    for (const gone of [
      "simulate_uk_tax_and_pension_sacrifice",
      "calculate_self_assessment_and_section24",
      "evaluate_student_loan_overpayment",
      "get_net_worth_history",
    ]) {
      expect(names).not.toContain(gone);
    }
    const uris = (await h.client.listResources()).resources.map((r) => r.uri);
    expect(uris).toEqual(["flump://schema"]);
    // Only PR D's two import prompts and the set-up and work log prompts (20 Dec 2026) exist;
    // the legacy prompts are gone.
    const prompts = (await h.client.listPrompts()).prompts.map((p) => p.name).sort();
    expect(prompts).toEqual([
      "import-spreadsheet",
      "log-work",
      "monthly-check-in",
      "set-up-from-spreadsheet",
    ]);
  });
});

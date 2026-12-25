// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { selfAssessmentPath, sourcePagePath } from "./tax-paths";

describe("tax paths", () => {
  it("carries the tax year in the link as 2026-27", () => {
    expect(sourcePagePath("rental", "2025/26")).toBe("/app/self-assessment/rental?year=2025-26");
    expect(sourcePagePath("paye")).toBe("/app/self-assessment/paye");
    expect(selfAssessmentPath("2024/25")).toBe("/app/self-assessment?year=2024-25");
    expect(selfAssessmentPath()).toBe("/app/self-assessment");
  });
});

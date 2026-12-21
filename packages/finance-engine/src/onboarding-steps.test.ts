// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { STEP_IDS as ENTRY_STEP_IDS } from "./onboarding-entry.js";
import { STEP_IDS } from "./onboarding-steps.js";

describe("the onboarding steps entry", () => {
  it("imports nothing, so the web app's entry bundle carries no engine code", () => {
    const source = readFileSync(resolve(__dirname, "onboarding-steps.ts"), "utf8");
    expect(source).not.toMatch(/^\s*(?:import|export)\s[^;]*\sfrom\s/m);
  });

  it("is the same list the onboarding entry exports, not a copy", () => {
    expect(STEP_IDS).toEqual(["income", "housing", "savings", "review"]);
    expect(ENTRY_STEP_IDS).toBe(STEP_IDS);
  });
});

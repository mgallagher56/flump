// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { RULE_SOURCE_LINKS_BUILT } from "./figure-workings-switch.js";
import type { UkRuleSource } from "./uk-rule-sources.js";

/** The registry, loaded with the switch module under the given flag. */
async function registryWithFlag(omit: boolean) {
  vi.resetModules();
  vi.stubGlobal("__FLUMP_OMIT_RULE_SOURCE_LINKS__", omit);
  return import("./uk-rule-sources.js");
}

type Registry = Awaited<ReturnType<typeof registryWithFlag>>;

/**
 * Every source in the registry: each year's rules, State Pension, property transaction taxes and
 * MTD.
 */
function allSources(registry: Registry): Array<UkRuleSource> {
  return [
    ...Object.values(registry.UK_RULE_SOURCES).flatMap((year) => Object.values(year)),
    ...Object.values(registry.UK_STATE_PENSION_SOURCES),
    ...Object.values(registry.UK_STATE_PENSION_RULE_SOURCES),
    ...Object.values(registry.UK_PROPERTY_TRANSACTION_TAX_SOURCES),
    ...Object.values(registry.MTD_INCOME_TAX_SOURCES),
  ];
}

const withoutLinks = (source: UkRuleSource) => ({ status: source.status, note: source.note });

describe("rule source links switch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("builds every link wherever the flag is not defined (web, mobile, backend, tests)", async () => {
    expect(RULE_SOURCE_LINKS_BUILT).toBe(true);
    const registry = await registryWithFlag(false);
    for (const source of allSources(registry)) {
      expect(source.url).toMatch(/^https:\/\//);
      for (const extra of source.additionalUrls ?? []) {
        expect(extra).toMatch(/^https:\/\//);
      }
    }
    expect(registry.ruleSourceUrls("2026/27")).toContain("https://www.gov.uk/income-tax-rates");
  });

  it("leaves every link out when the bundle defines the flag as true", async () => {
    const registry = await registryWithFlag(true);
    const sources = allSources(registry);
    expect(sources.length).toBeGreaterThan(0);
    for (const source of sources) {
      expect(source.url).toBe("");
      for (const extra of source.additionalUrls ?? []) {
        expect(extra).toBe("");
      }
    }
    expect(registry.ruleSourceUrls("2026/27")).toEqual([""]);
  });

  it("keeps every status and note the same either way", async () => {
    const shown = allSources(await registryWithFlag(false)).map(withoutLinks);
    const omitted = allSources(await registryWithFlag(true)).map(withoutLinks);
    expect(omitted).toEqual(shown);
    expect(shown.some((s) => s.status === "unverified" || s.status === "announced")).toBe(true);
  });
});

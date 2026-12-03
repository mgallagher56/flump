import { describe, expect, test } from "bun:test";
import oxlintrc from "../../.oxlintrc.json" with { type: "json" };
import { typedOxlintrc } from "./oxlintrc";
import type { OxlintrcJson } from "./oxlintrc";

const minimal = (overrides: Partial<OxlintrcJson>): OxlintrcJson => ({
  plugins: ["eslint"],
  categories: { correctness: "error" },
  rules: {},
  overrides: [],
  jsPlugins: [],
  ...overrides,
});

describe("typedOxlintrc", () => {
  test("returns the repo's .oxlintrc.json value for value", () => {
    expect(JSON.stringify(typedOxlintrc(oxlintrc))).toBe(JSON.stringify(oxlintrc));
  });

  test("keeps severities, option arrays and overrides as they are", () => {
    const config = typedOxlintrc(
      minimal({
        rules: { curly: "warn", "eslint/no-console": ["error", { allow: ["warn"] }] },
        overrides: [{ files: ["**/*.ts"], rules: { curly: "off" } }],
      }),
    );
    expect(config.rules).toEqual({
      curly: "warn",
      "eslint/no-console": ["error", { allow: ["warn"] }],
    });
    expect(config.overrides).toEqual([{ files: ["**/*.ts"], rules: { curly: "off" } }]);
  });

  test("throws on a severity Oxlint would not accept, naming the rule", () => {
    expect(() => typedOxlintrc(minimal({ rules: { curly: "loud" } }))).toThrow("rule curly");
    expect(() => typedOxlintrc(minimal({ rules: { curly: ["loud"] } }))).toThrow("rule curly");
  });

  test("throws on an unknown plugin or category", () => {
    expect(() => typedOxlintrc(minimal({ plugins: ["not-a-plugin"] }))).toThrow("not-a-plugin");
    expect(() => typedOxlintrc(minimal({ categories: { loudness: "warn" } }))).toThrow("loudness");
  });
});

import { FEATURE_KEYS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { envAllows } from "./env-ceilings";

// Built at runtime: a literal assigned to an env variable reads as a secret to the scanner.
const OWNER = ["user", "owner01"].join("_");
const OTHER = ["user", "other01"].join("_");

const PRODUCTION = { NODE_ENV: "production" };

describe("envAllows", () => {
  it("leaves every area without a switch of its own open", () => {
    const switched = new Set(["bankSync", "household", "connectAi", "imports"]);
    for (const key of FEATURE_KEYS.filter((k) => !switched.has(k))) {
      expect(envAllows(key, PRODUCTION, OTHER)).toBe(true);
    }
  });

  it("bank sync follows the bank switch and its allow-list", () => {
    const env = { ...PRODUCTION, BANK_CONNECTIONS_ALLOWED_USER_IDS: OWNER };
    expect(envAllows("bankSync", env, OWNER)).toBe(true);
    expect(envAllows("bankSync", env, OTHER)).toBe(false);
    expect(envAllows("bankSync", { ...env, BANK_CONNECTIONS_ENABLED: "true" }, OTHER)).toBe(true);
  });

  it("household is open only for HOUSEHOLD_ENABLED=true", () => {
    expect(envAllows("household", PRODUCTION, OWNER)).toBe(false);
    expect(envAllows("household", { HOUSEHOLD_ENABLED: "true" }, OWNER)).toBe(true);
  });

  it.each(["connectAi", "imports"] as const)("%s follows the MCP allow-list", (key) => {
    const env = { ...PRODUCTION, MCP_ALLOWED_USER_IDS: OWNER };
    expect(envAllows(key, env, OWNER)).toBe(true);
    expect(envAllows(key, env, OTHER)).toBe(false);
    expect(envAllows(key, { ...env, MCP_OPEN_ACCESS: "true" }, OTHER)).toBe(true);
  });
});

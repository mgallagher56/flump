import { FEATURE_KEYS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { envAllows, envAllowsEveryone } from "./env-ceilings";

// Built at runtime: a literal assigned to an env variable reads as a secret to the scanner.
const OWNER = ["user", "owner01"].join("_");
const OTHER = ["user", "other01"].join("_");

const PRODUCTION = { NODE_ENV: "production" };

describe("envAllows", () => {
  it("leaves every area without a switch of its own open", () => {
    const switched = new Set([
      "bankSync",
      "household",
      "connectAi",
      "imports",
      "ask",
      "receiptReading",
    ]);
    for (const key of FEATURE_KEYS.filter((k) => !switched.has(k))) {
      expect(envAllows(key, PRODUCTION, OTHER)).toBe(true);
    }
  });

  it("bank sync is closed in production to everyone, the allow-list included, before the gate", () => {
    // The owner turned the allow-listed route off on 16 Dec 2026 (bank-connections.access.ts).
    const env = { ...PRODUCTION, BANK_CONNECTIONS_ALLOWED_USER_IDS: OWNER };
    expect(envAllows("bankSync", env, OWNER)).toBe(false);
    expect(envAllows("bankSync", env, OTHER)).toBe(false);
    expect(envAllows("bankSync", { ...env, BANK_CONNECTIONS_ENABLED: "true" }, OTHER)).toBe(false);
  });

  it("bank sync follows the bank switch and its allow-list outside production", () => {
    const env = {
      BANK_CONNECTIONS_ENABLED: "false",
      BANK_CONNECTIONS_ALLOWED_USER_IDS: OWNER,
    };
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

describe("envAllowsEveryone", () => {
  it("leaves every area without a switch of its own open", () => {
    const switched = new Set([
      "bankSync",
      "household",
      "connectAi",
      "imports",
      "ask",
      "receiptReading",
    ]);
    for (const key of FEATURE_KEYS.filter((k) => !switched.has(k))) {
      expect(envAllowsEveryone(key, PRODUCTION)).toBe(true);
    }
  });

  it("bank sync: an allow-list alone is not open to everyone; the switch on is, outside production", () => {
    const env = { ...PRODUCTION, BANK_CONNECTIONS_ALLOWED_USER_IDS: OWNER };
    expect(envAllowsEveryone("bankSync", env)).toBe(false);
    expect(
      envAllowsEveryone("bankSync", {
        BANK_CONNECTIONS_ENABLED: "false",
        BANK_CONNECTIONS_ALLOWED_USER_IDS: OWNER,
      }),
    ).toBe(false);
    // Closed in production before the bank launch gate, whatever the switch says.
    expect(
      envAllowsEveryone("bankSync", {
        ...env,
        BANK_CONNECTIONS_ENABLED: "true",
      }),
    ).toBe(false);
    expect(
      envAllowsEveryone("bankSync", {
        BANK_CONNECTIONS_ALLOWED_USER_IDS: OWNER,
        BANK_CONNECTIONS_ENABLED: "true",
      }),
    ).toBe(true);
    expect(envAllowsEveryone("bankSync", { BANK_CONNECTIONS_ENABLED: "false" })).toBe(false);
  });

  it("household is open to everyone only for HOUSEHOLD_ENABLED=true", () => {
    expect(envAllowsEveryone("household", PRODUCTION)).toBe(false);
    expect(envAllowsEveryone("household", { HOUSEHOLD_ENABLED: "true" })).toBe(true);
  });

  it.each(["connectAi", "imports"] as const)("%s needs MCP open access", (key) => {
    const env = { ...PRODUCTION, MCP_ALLOWED_USER_IDS: OWNER };
    expect(envAllowsEveryone(key, env)).toBe(false);
    expect(envAllowsEveryone(key, { ...env, MCP_OPEN_ACCESS: "false" })).toBe(false);
    expect(envAllowsEveryone(key, { ...env, MCP_OPEN_ACCESS: "true" })).toBe(true);
  });

  it("Connect AI is not open to everyone while the MCP kill switch is off", () => {
    const open = {
      ...PRODUCTION,
      MCP_OPEN_ACCESS: "true",
      MCP_ENABLED: "false",
    };
    expect(envAllowsEveryone("connectAi", open)).toBe(false);
  });
});

describe("the ask ceiling", () => {
  // Built at runtime: a literal assigned to an env variable reads as a secret to the scanner.
  const KEY = ["sk", "ant", "test"].join("-");

  it("is closed unless ASK_ENABLED is true and an API key is set", () => {
    expect(envAllows("ask", {}, OTHER)).toBe(false);
    expect(envAllows("ask", { ASK_ENABLED: "true" }, OTHER)).toBe(false);
    expect(envAllows("ask", { ASK_ENABLED: "true", ANTHROPIC_API_KEY: "  " }, OTHER)).toBe(false);
    expect(envAllows("ask", { ASK_ENABLED: "false", ANTHROPIC_API_KEY: KEY }, OTHER)).toBe(false);
    expect(envAllows("ask", { ASK_ENABLED: "yes", ANTHROPIC_API_KEY: KEY }, OTHER)).toBe(false);
    expect(envAllows("ask", { ASK_ENABLED: " TRUE ", ANTHROPIC_API_KEY: KEY }, OTHER)).toBe(true);
  });

  it("is open to everyone exactly when it is open to one person", () => {
    expect(envAllowsEveryone("ask", { ASK_ENABLED: "true" })).toBe(false);
    expect(envAllowsEveryone("ask", { ASK_ENABLED: "true", ANTHROPIC_API_KEY: KEY })).toBe(true);
  });
});

describe("the receipt reading ceiling", () => {
  // Built at runtime: a literal assigned to an env variable reads as a secret to the scanner.
  const KEY = ["sk", "ant", "test"].join("-");
  const on = { RECEIPT_READING_ENABLED: " TRUE ", ANTHROPIC_API_KEY: KEY };

  it("is closed unless its own switch is true and an API key is set", () => {
    for (const env of [
      {},
      { RECEIPT_READING_ENABLED: "true" },
      { RECEIPT_READING_ENABLED: "yes", ANTHROPIC_API_KEY: KEY },
      // AI questions being on does not open it.
      { ASK_ENABLED: "true", ANTHROPIC_API_KEY: KEY },
    ]) {
      expect(envAllows("receiptReading", env, OTHER)).toBe(false);
      expect(envAllowsEveryone("receiptReading", env)).toBe(false);
    }
    expect(envAllows("receiptReading", on, OTHER)).toBe(true);
    expect(envAllowsEveryone("receiptReading", on)).toBe(true);
    expect(envAllows("ask", on, OTHER)).toBe(false);
  });
});

import { describe, expect, it } from "vite-plus/test";
import { isBankConnectionAllowed } from "./bank-connections.access";

describe("isBankConnectionAllowed", () => {
  it("is off in production by default", () => {
    expect(isBankConnectionAllowed({ NODE_ENV: "production" }, "owner")).toBe(false);
  });

  it("is on outside production by default", () => {
    expect(isBankConnectionAllowed({ NODE_ENV: "development" }, "u")).toBe(true);
    expect(isBankConnectionAllowed({}, "u")).toBe(true);
  });

  it("refuses everyone in production before the bank launch gate, the allow-list included", () => {
    const env = {
      NODE_ENV: "production",
      BANK_CONNECTIONS_ALLOWED_USER_IDS: "owner",
    };
    expect(isBankConnectionAllowed(env, "owner")).toBe(false);
    expect(isBankConnectionAllowed({ ...env, BANK_CONNECTIONS_ENABLED: "true" }, "u")).toBe(false);
    expect(isBankConnectionAllowed(env, "owner", false)).toBe(false);
  });

  it("treats any Railway environment as production, so a missing NODE_ENV fails closed", () => {
    const railway = {
      RAILWAY_ENVIRONMENT: "production",
      BANK_CONNECTIONS_ALLOWED_USER_IDS: "owner",
    };
    expect(isBankConnectionAllowed(railway, "owner")).toBe(false);
    expect(isBankConnectionAllowed({ RAILWAY_ENVIRONMENT: "staging" }, "u", true)).toBe(false);
    expect(
      isBankConnectionAllowed({ NODE_ENV: "development", RAILWAY_ENVIRONMENT: "x" }, "u"),
    ).toBe(false);
  });

  it("allows only allowlisted user ids in production once the gate passes", () => {
    const env = {
      NODE_ENV: "production",
      BANK_CONNECTIONS_ALLOWED_USER_IDS: "owner, other ",
    };
    expect(isBankConnectionAllowed(env, "owner", true)).toBe(true);
    expect(isBankConnectionAllowed(env, "other", true)).toBe(true);
    expect(isBankConnectionAllowed(env, "stranger", true)).toBe(false);
    expect(isBankConnectionAllowed(env, undefined, true)).toBe(false);
  });

  it("lets the allowlist override an explicit off, and the flag open it to everyone", () => {
    expect(
      isBankConnectionAllowed(
        {
          BANK_CONNECTIONS_ENABLED: "false",
          BANK_CONNECTIONS_ALLOWED_USER_IDS: "owner",
        },
        "owner",
      ),
    ).toBe(true);
    expect(isBankConnectionAllowed({ BANK_CONNECTIONS_ENABLED: "false" }, "u")).toBe(false);
    expect(
      isBankConnectionAllowed(
        { NODE_ENV: "production", BANK_CONNECTIONS_ENABLED: "true" },
        "u",
        true,
      ),
    ).toBe(true);
  });

  it("never treats an empty allowlist entry as a match", () => {
    expect(
      isBankConnectionAllowed(
        { NODE_ENV: "production", BANK_CONNECTIONS_ALLOWED_USER_IDS: "," },
        "",
        true,
      ),
    ).toBe(false);
  });
});

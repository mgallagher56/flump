import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";
import {
  assertBootGuards,
  BankLaunchGateError,
  BillingConfigIncompleteError,
  ContractModeNotEnforcedError,
  HouseholdGateError,
  OpenBetaNotConfirmedError,
  OwnSignInConfigError,
  ReceiptStorageNotConfiguredError,
  validateBootEnv,
} from "./boot-guards";
import { EnvValidationError } from "./env.schema";
import { HOUSEHOLD_LAUNCH_CONDITIONS_MET, isHouseholdEnabled } from "./household-gate";
import { BANK_LAUNCH_GATE_PASSED } from "./launch-gate";

/** The receipt bucket's variables, as Railway sets them on a service that references a bucket. */
const BUCKET = {
  AWS_ENDPOINT_URL: "https://storage.example.invalid",
  AWS_ACCESS_KEY_ID: "access-id",
  AWS_SECRET_ACCESS_KEY: "s".repeat(40),
  AWS_S3_BUCKET_NAME: "receipts-bucket",
};

const PROD = {
  ...BUCKET,
  NODE_ENV: "production",
  DATABASE_URL: "postgres://u:p@db.internal:5432/flump",
  CORS_ALLOWED_ORIGINS: "https://app.example.invalid",
  MCP_AUDIT_HMAC_KEY: "k".repeat(32),
  DELETION_TOMBSTONE_KEY: "t".repeat(32),
  WEB_CLIENT_IP_HMAC_KEY: "h".repeat(32),
  WORKOS_API_KEY: "w".repeat(32),
  WORKOS_CLIENT_ID: "client_123",
  BANKING_TOKEN_ENCRYPTION_KEY: "b".repeat(64),
  RECEIPT_ENCRYPTION_KEY: "r".repeat(64),
  BETA_ALLOWED_USER_IDS: "user_01",
};

describe("Flump's own sign-in guard", () => {
  const ON = {
    ...PROD,
    OWN_SIGN_IN: "true",
    TURNSTILE_SECRET_KEY: "0x4-test",
    WEB_ORIGIN: "https://app.example.invalid",
  };

  it("needs nothing while the switch is off", () => {
    expect(() => assertBootGuards({ ...PROD, OWN_SIGN_IN: "false" })).not.toThrow();
    expect(() => assertBootGuards(ON)).not.toThrow();
  });

  it.each([
    "TURNSTILE_SECRET_KEY",
    "WEB_CLIENT_IP_HMAC_KEY",
    "WEB_ORIGIN",
    "WORKOS_API_KEY",
    "WORKOS_CLIENT_ID",
  ])("refuses the switch without %s, on any machine", (name) => {
    const boot = () => assertBootGuards({ ...ON, NODE_ENV: "development", [name]: " " });
    expect(boot).toThrow(OwnSignInConfigError);
    expect(boot).toThrow(name);
  });

  it("refuses Cloudflare's test key on a deployment only", () => {
    const testKey = { ...ON, TURNSTILE_SECRET_KEY: `1x${"0".repeat(31)}AA` };
    expect(() => assertBootGuards(testKey)).toThrow(OwnSignInConfigError);
    expect(() => assertBootGuards({ ...testKey, NODE_ENV: "development" })).not.toThrow();
  });
});

describe("open beta guard (M12, D8)", () => {
  it("refuses production with neither allow-list, no beta admin and no BETA_OPEN", () => {
    const env = { ...PROD, BETA_ALLOWED_USER_IDS: undefined };
    expect(() => assertBootGuards(env)).toThrow(OpenBetaNotConfirmedError);
    expect(() => assertBootGuards({ ...env, BETA_OPEN: "false" })).toThrow(
      OpenBetaNotConfirmedError,
    );
    // An admin list of only separators names nobody.
    expect(() => assertBootGuards({ ...env, BETA_ADMIN_USER_IDS: " , " })).toThrow(
      OpenBetaNotConfirmedError,
    );
  });

  it("refuses a Railway process with nothing set, whatever NODE_ENV says", () => {
    for (const NODE_ENV of ["development", "test", undefined]) {
      expect(() => assertBootGuards({ NODE_ENV, RAILWAY_ENVIRONMENT: "staging" })).toThrow(
        OpenBetaNotConfirmedError,
      );
    }
    expect(() =>
      assertBootGuards({
        ...BUCKET,
        NODE_ENV: "development",
        RAILWAY_ENVIRONMENT: "staging",
        BETA_OPEN: "true",
      }),
    ).not.toThrow();
  });

  it("allows production with only BETA_ADMIN_USER_IDS (invite links)", () => {
    expect(() =>
      assertBootGuards({
        ...PROD,
        BETA_ALLOWED_USER_IDS: undefined,
        BETA_ADMIN_USER_IDS: "user_01",
      }),
    ).not.toThrow();
  });

  it("allows production with either allow-list, or BETA_OPEN=true", () => {
    expect(() => assertBootGuards(PROD)).not.toThrow();
    expect(() =>
      assertBootGuards({ ...PROD, BETA_ALLOWED_USER_IDS: undefined, BETA_ALLOWED_EMAILS: "a@b.c" }),
    ).not.toThrow();
    expect(() =>
      assertBootGuards({ ...PROD, BETA_ALLOWED_USER_IDS: undefined, BETA_OPEN: "TRUE" }),
    ).not.toThrow();
  });

  it("does not apply outside production", () => {
    expect(() => assertBootGuards({ NODE_ENV: "development" })).not.toThrow();
    expect(() => assertBootGuards({ NODE_ENV: "test" })).not.toThrow();
  });

  it("names the variables, with a stable error name", () => {
    const error = new OpenBetaNotConfirmedError();
    expect(error.name).toBe("OpenBetaNotConfirmedError");
    expect(error.message).toContain("BETA_OPEN=true");
    expect(error.message).toContain("BETA_ADMIN_USER_IDS");
  });
});

describe("receipt storage guard", () => {
  it("refuses production without each bucket variable, naming the missing ones only", () => {
    for (const name of Object.keys(BUCKET)) {
      const env = { ...PROD, [name]: " " };
      expect(() => assertBootGuards(env), name).toThrow(ReceiptStorageNotConfiguredError);
      expect(() => assertBootGuards(env), name).toThrow(new RegExp(`set ${name} \\(`));
    }
    expect(() => assertBootGuards(PROD)).not.toThrow();
  });

  it("refuses Railway without the bucket whatever NODE_ENV says", () => {
    const railway = { BETA_OPEN: "true", NODE_ENV: "development", RAILWAY_ENVIRONMENT: "staging" };
    expect(() => assertBootGuards(railway)).toThrow(ReceiptStorageNotConfiguredError);
    expect(() => assertBootGuards({ ...railway, ...BUCKET })).not.toThrow();
  });

  it("allows a local process without a bucket (the development directory store)", () => {
    expect(() => assertBootGuards({ NODE_ENV: "development" })).not.toThrow();
    expect(() => assertBootGuards({ NODE_ENV: "test" })).not.toThrow();
  });

  it("names every missing variable, never a value, with a stable error name", () => {
    const error = new ReceiptStorageNotConfiguredError(["AWS_ENDPOINT_URL", "AWS_S3_BUCKET_NAME"]);
    expect(error.name).toBe("ReceiptStorageNotConfiguredError");
    expect(error.message).toBe(
      "Production and Railway need the receipt bucket: set AWS_ENDPOINT_URL, AWS_S3_BUCKET_NAME (reference them from the Railway bucket)",
    );
  });
});

describe("contract mode guard (M6)", () => {
  it.each(["shadow", "off", "OFF"])("refuses CONTRACT_MODE=%s in production", (mode) => {
    expect(() => assertBootGuards({ ...PROD, CONTRACT_MODE: mode })).toThrow(
      ContractModeNotEnforcedError,
    );
  });

  it("allows enforce or unset in production, and anything outside it", () => {
    expect(() => assertBootGuards({ ...PROD, CONTRACT_MODE: "enforce" })).not.toThrow();
    expect(() => assertBootGuards(PROD)).not.toThrow();
    expect(() =>
      assertBootGuards({ NODE_ENV: "development", CONTRACT_MODE: "shadow" }),
    ).not.toThrow();
  });
});

describe("bank launch gate guard", () => {
  it("is closed until BE-12 flips it", () => {
    expect(BANK_LAUNCH_GATE_PASSED).toBe(false);
  });

  it.each(["development", "test", "production"])(
    "refuses BANK_CONNECTIONS_ENABLED=true in %s while the gate is closed",
    (nodeEnv) => {
      expect(() =>
        assertBootGuards({ ...PROD, NODE_ENV: nodeEnv, BANK_CONNECTIONS_ENABLED: " True " }),
      ).toThrow(BankLaunchGateError);
    },
  );

  it("allows the flag once the gate passes, and false or unset always", () => {
    expect(() =>
      assertBootGuards(
        { ...PROD, BANK_CONNECTIONS_ENABLED: "true" },
        { bankLaunchGatePassed: true },
      ),
    ).not.toThrow();
    expect(() => assertBootGuards({ ...PROD, BANK_CONNECTIONS_ENABLED: "false" })).not.toThrow();
    expect(() =>
      assertBootGuards({ ...PROD, BANK_CONNECTIONS_ALLOWED_USER_IDS: "user_01" }),
    ).not.toThrow();
  });

  it("has a stable error name", () => {
    expect(new BankLaunchGateError().name).toBe("BankLaunchGateError");
  });
});

describe("household gate guard (E34 C3)", () => {
  it("is closed until the owner records the launch conditions", () => {
    expect(HOUSEHOLD_LAUNCH_CONDITIONS_MET).toBe(false);
  });

  it("is off unless the variable is exactly true", () => {
    expect(isHouseholdEnabled({})).toBe(false);
    for (const value of ["", "false", "1", "yes", "on", "truthy"]) {
      expect(isHouseholdEnabled({ HOUSEHOLD_ENABLED: value })).toBe(false);
    }
    expect(isHouseholdEnabled({ HOUSEHOLD_ENABLED: " True " })).toBe(true);
  });

  it("refuses HOUSEHOLD_ENABLED=true in production while the conditions are not met", () => {
    expect(() => assertBootGuards({ ...PROD, HOUSEHOLD_ENABLED: "true" })).toThrow(
      HouseholdGateError,
    );
  });

  it("refuses it on Railway whatever NODE_ENV says", () => {
    expect(() =>
      assertBootGuards({
        ...PROD,
        NODE_ENV: "development",
        RAILWAY_ENVIRONMENT: "production",
        HOUSEHOLD_ENABLED: "TRUE",
      }),
    ).toThrow(HouseholdGateError);
  });

  it("cannot be reached on Railway or in production by any other spelling: on means refused", () => {
    const spellings = ["true", "TRUE", " True ", "1", "yes", "on", "enabled", "t", "true1", ""];
    for (const where of [PROD, { ...PROD, NODE_ENV: "development", RAILWAY_ENVIRONMENT: "x" }]) {
      for (const value of spellings) {
        const env = { ...where, HOUSEHOLD_ENABLED: value };
        // Either the switch reads off, or boot refuses: never on with the conditions unmet.
        if (isHouseholdEnabled(env)) {
          expect(() => assertBootGuards(env), value).toThrow(HouseholdGateError);
        } else {
          expect(() => assertBootGuards(env), value).not.toThrow();
        }
      }
      expect(spellings.filter((v) => isHouseholdEnabled({ HOUSEHOLD_ENABLED: v }))).toEqual([
        "true",
        "TRUE",
        " True ",
      ]);
    }
  });

  it("allows it in a local process, for the disposable test stack", () => {
    expect(() =>
      assertBootGuards({ NODE_ENV: "development", HOUSEHOLD_ENABLED: "true" }),
    ).not.toThrow();
  });

  it("allows it in production once the conditions are met, and off always", () => {
    expect(() =>
      assertBootGuards({ ...PROD, HOUSEHOLD_ENABLED: "true" }, { householdConditionsMet: true }),
    ).not.toThrow();
    expect(() => assertBootGuards({ ...PROD, HOUSEHOLD_ENABLED: "false" })).not.toThrow();
    expect(() => assertBootGuards(PROD)).not.toThrow();
  });

  it("names the conditions and the owner, with a stable error name", () => {
    const error = new HouseholdGateError();
    expect(error.name).toBe("HouseholdGateError");
    // The owner dropped the charity review and the help line wording on 23 December 2026.
    expect(error.message).not.toContain("CD7");
    expect(error.message).toContain("DPIA");
    expect(error.message).not.toContain("CD10");
    expect(error.message).toContain("Only the owner");
  });
});

describe("validateBootEnv", () => {
  it("runs the schema before the guards and returns the typed environment", () => {
    expect(() => validateBootEnv({ ...PROD, CORS_ALLOWED_ORIGINS: undefined })).toThrow(
      EnvValidationError,
    );
    const env = validateBootEnv({ ...PROD, PORT: "4001" });
    expect(env.PORT).toBe(4001);
  });

  it("throws the guard error for a valid but unsafe environment", () => {
    expect(() => validateBootEnv({ ...PROD, CONTRACT_MODE: "off" })).toThrow(
      ContractModeNotEnforcedError,
    );
  });
});

describe("billing partial config guard", () => {
  const rk = ["rk", "test", randomBytes(12).toString("hex")].join("_");
  const wh = ["whsec", randomBytes(12).toString("hex")].join("_");
  const bpc = ["bpc", randomBytes(8).toString("hex")].join("_");

  it("allows none set or all three set in production and Railway", () => {
    expect(() => assertBootGuards(PROD)).not.toThrow();
    const full = {
      ...PROD,
      STRIPE_SECRET_KEY: rk,
      STRIPE_WEBHOOK_SECRET: wh,
      STRIPE_PORTAL_CONFIG_ID: bpc,
    };
    expect(() => assertBootGuards(full)).not.toThrow();
    expect(() =>
      assertBootGuards({ ...full, NODE_ENV: "development", RAILWAY_ENVIRONMENT: "staging" }),
    ).not.toThrow();
  });

  it("refuses a partial set in production and Railway, naming missing vars only", () => {
    expect(() => assertBootGuards({ ...PROD, STRIPE_SECRET_KEY: rk })).toThrow(
      BillingConfigIncompleteError,
    );
    expect(() => assertBootGuards({ ...PROD, STRIPE_SECRET_KEY: rk })).toThrow(
      /STRIPE_WEBHOOK_SECRET, STRIPE_PORTAL_CONFIG_ID/,
    );
    try {
      assertBootGuards({
        ...PROD,
        NODE_ENV: "development",
        RAILWAY_ENVIRONMENT: "staging",
        STRIPE_SECRET_KEY: rk,
        STRIPE_WEBHOOK_SECRET: wh,
      });
      throw new Error("expected throw");
    } catch (error) {
      expect(error).toBeInstanceOf(BillingConfigIncompleteError);
      if (error instanceof Error) {
        expect(error.message).toContain("STRIPE_PORTAL_CONFIG_ID");
        expect(error.message).not.toContain(rk);
        expect(error.message).not.toContain(wh);
      }
    }
  });

  it("allows a partial set outside production and Railway", () => {
    expect(() =>
      assertBootGuards({ NODE_ENV: "development", STRIPE_SECRET_KEY: rk }),
    ).not.toThrow();
  });
});

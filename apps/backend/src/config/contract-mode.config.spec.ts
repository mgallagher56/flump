import { CONTRACT_GROUPS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { assertContractModeForEnv } from "./contract-mode.config";

const prod = (extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({
  NODE_ENV: "production",
  ...extra,
});

describe("assertContractModeForEnv", () => {
  it("boots in production when the contract is enforced (unset, enforce, all groups)", () => {
    expect(() => assertContractModeForEnv(prod(), CONTRACT_GROUPS)).not.toThrow();
    expect(() =>
      assertContractModeForEnv(prod({ CONTRACT_MODE: "enforce" }), CONTRACT_GROUPS),
    ).not.toThrow();
    expect(() =>
      assertContractModeForEnv(prod({ CONTRACT_MODE: " Enforce " }), CONTRACT_GROUPS),
    ).not.toThrow();
    expect(() =>
      assertContractModeForEnv(prod({ CONTRACT_ENFORCE_GROUPS: "all" }), CONTRACT_GROUPS),
    ).not.toThrow();
    expect(() =>
      assertContractModeForEnv(
        prod({ CONTRACT_ENFORCE_GROUPS: CONTRACT_GROUPS.join(",") }),
        CONTRACT_GROUPS,
      ),
    ).not.toThrow();
  });

  it.each(["shadow", "off", "enforce-ish"])(
    "refuses to boot in production with CONTRACT_MODE=%s",
    (mode) => {
      expect(() =>
        assertContractModeForEnv(prod({ CONTRACT_MODE: mode }), CONTRACT_GROUPS),
      ).toThrow(/CONTRACT_MODE must be "enforce"/);
    },
  );

  it("refuses to boot in production when only some groups are enforced", () => {
    expect(() =>
      assertContractModeForEnv(prod({ CONTRACT_ENFORCE_GROUPS: "accounts" }), CONTRACT_GROUPS),
    ).toThrow(/CONTRACT_ENFORCE_GROUPS/);
  });

  it("leaves the escape hatches open outside production", () => {
    for (const NODE_ENV of ["development", "test", undefined]) {
      expect(() =>
        assertContractModeForEnv(
          {
            NODE_ENV,
            CONTRACT_MODE: "shadow",
            CONTRACT_ENFORCE_GROUPS: "accounts",
          },
          CONTRACT_GROUPS,
        ),
      ).not.toThrow();
    }
  });
});

import { describe, expect, it } from "vite-plus/test";
import { isBetaAdmin } from "./beta-access";

// WorkOS user ids carry upper-case letters (for example `user_01H...`), so a sample id is
// built the same way at runtime.
const ADMIN = `user_01${"H".repeat(4)}${"X".repeat(20)}`;

describe("isBetaAdmin", () => {
  it("matches a listed WorkOS user id exactly, with spaces round the commas", () => {
    const env = { BETA_ADMIN_USER_IDS: `user_two , ${ADMIN} ` };
    expect(isBetaAdmin(env, ADMIN)).toBe(true);
    expect(isBetaAdmin(env, "user_two")).toBe(true);
    expect(isBetaAdmin(env, ADMIN.toLowerCase())).toBe(false);
    expect(isBetaAdmin(env, "user_three")).toBe(false);
  });

  it("is nobody with no list, a list of separators, or no user id", () => {
    expect(isBetaAdmin({}, ADMIN)).toBe(false);
    expect(isBetaAdmin({ BETA_ADMIN_USER_IDS: " , " }, "")).toBe(false);
    expect(isBetaAdmin({ BETA_ADMIN_USER_IDS: ADMIN }, undefined)).toBe(false);
  });
});

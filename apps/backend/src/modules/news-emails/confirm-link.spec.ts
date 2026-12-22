import { describe, expect, it } from "vite-plus/test";
import { openConfirmLink, sealConfirmLink } from "./confirm-link";

const issuedAt = new Date("2026-12-22T12:00:00Z");
const link = { email: "sam@example.invalid", consentVersion: "news-emails-1", issuedAt };
const WEEK = 7 * 24 * 60 * 60 * 1000;
const env = { MCP_AUDIT_HMAC_KEY: "a-key-for-this-test" };
const after = (ms: number) => new Date(issuedAt.getTime() + ms);

describe("the confirm link", () => {
  it("gives back what was put in it", () => {
    expect(openConfirmLink(sealConfirmLink(link, env), issuedAt, env)).toEqual(link);
  });

  it("works for exactly 7 days", () => {
    const token = sealConfirmLink(link, env);
    expect(openConfirmLink(token, after(WEEK), env)?.email).toBe(link.email);
    expect(openConfirmLink(token, after(WEEK + 1), env)).toBeNull();
  });

  it("does not show the address, and differs each time", () => {
    const token = sealConfirmLink(link, env);
    expect(Buffer.from(token, "base64url").toString("latin1")).not.toContain("sam");
    expect(sealConfirmLink(link, env)).not.toBe(token);
  });

  it("refuses a changed token, another key's and nonsense", () => {
    const token = sealConfirmLink(link, env);
    const bytes = Buffer.from(token, "base64url");
    for (const at of [0, 12, bytes.length - 1]) {
      const changed = Buffer.from(bytes);
      changed.writeUInt8(changed.readUInt8(at) ^ 1, at);
      expect(
        openConfirmLink(changed.toString("base64url"), issuedAt, env),
        `byte ${at}`,
      ).toBeNull();
    }
    expect(openConfirmLink(token, issuedAt, { MCP_AUDIT_HMAC_KEY: "another-key" })).toBeNull();
    for (const nonsense of ["x", bytes.subarray(0, 28).toString("base64url"), "a".repeat(80)]) {
      expect(openConfirmLink(nonsense, issuedAt, env)).toBeNull();
    }
  });
});

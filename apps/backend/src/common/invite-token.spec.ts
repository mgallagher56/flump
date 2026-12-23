import { describe, expect, it } from "vite-plus/test";
import { hashInviteToken, newInviteToken } from "./invite-token";

describe("invite tokens", () => {
  it("are 43 base64url characters (32 bytes) and differ every time", () => {
    const a = newInviteToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newInviteToken()).not.toBe(a);
  });

  it("are stored as their SHA-256 hex", () => {
    // SHA-256("abc"), the FIPS 180-2 test vector.
    expect(hashInviteToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

import { describe, expect, it } from "vite-plus/test";
import type { BankConnection } from "../../entities/bank-connection.entity";
import { toPublicConnection } from "./bank-connection.public";

describe("toPublicConnection", () => {
  it("drops tokens and userId and keeps the public fields", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const result = toPublicConnection({
      id: "c1",
      userId: "u1",
      institutionId: "monzo",
      status: "connected",
      accessToken: "enc-access",
      refreshToken: "enc-refresh",
      expiresAt: null,
      authType: "token",
      lastSyncedAt: now,
      createdAt: now,
      updatedAt: now,
    } as BankConnection);

    const keys = Object.keys(result);
    expect(keys).not.toContain("accessToken");
    expect(keys).not.toContain("refreshToken");
    expect(keys).not.toContain("userId");
    expect(result).toEqual({
      id: "c1",
      institutionId: "monzo",
      institutionName: "Monzo Bank",
      status: "connected",
      authType: "token",
      expiresAt: null,
      lastSyncedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  });

  it("always carries expiresAt, null when the saved entity never set it", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const result = toPublicConnection({
      id: "c1",
      institutionId: "monzo",
      status: "connected",
      authType: "token",
      lastSyncedAt: now,
      createdAt: now,
      updatedAt: now,
    } as BankConnection);
    expect(result).toHaveProperty("expiresAt", null);
  });

  it("derives institutionName from institutionId, since the name is not stored (E36 D2)", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const row: Omit<BankConnection, "institutionId"> = {
      id: "c1",
      userId: "u1",
      status: "connected",
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
      authType: "token",
      lastSyncedAt: now,
      syncStartedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    expect(toPublicConnection({ ...row, institutionId: "Starling" }).institutionName).toBe(
      "Starling Bank",
    );
    expect(toPublicConnection({ ...row, institutionId: "acme" }).institutionName).toBe("acme");
  });
});

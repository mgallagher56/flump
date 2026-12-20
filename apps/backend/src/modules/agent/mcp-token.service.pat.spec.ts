import { WRITE_STAGE_SCOPE as ContractWriteStageScope } from "@flump/api-contract";
import { WRITE_STAGE_SCOPE } from "@flump/mcp";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import type { PlanService } from "../../billing/plan.service";
import { AuditEvent } from "../../entities/audit-event.entity";
import { Consent } from "../../entities/consent.entity";
import { McpToken } from "../../entities/mcp-token.entity";
import { allowAllPlanService } from "../../testing/billingDeps";
import { fakeAuthGate } from "../../testing/fake-auth-gate";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { McpTokenService } from "./mcp-token.service";

function buildTokenService(planService: PlanService = allowAllPlanService()) {
  const repo = {
    create: (v: Record<string, unknown>) => ({ ...v }),
    save: vi.fn(async (v: Record<string, unknown>) => ({
      id: "tok_new",
      createdAt: new Date(),
      ...v,
    })),
    manager: {} as unknown,
  };
  const auditInsert = vi.fn(async () => undefined);
  const consentInsert = vi.fn(async () => undefined);
  const consentUpdate = vi.fn(async () => ({ affected: 1 }));
  const tokenUpdate = vi.fn(async () => ({ affected: 1 }));
  const m = {
    getRepository: (entity: unknown) => {
      if (entity === McpToken) {
        return { save: repo.save, update: tokenUpdate };
      }
      if (entity === AuditEvent) {
        return { insert: auditInsert };
      }
      if (entity === Consent) {
        return { insert: consentInsert, update: consentUpdate };
      }
      throw new Error("unexpected repository");
    },
  };
  repo.manager = { transaction: async (fn: (m: unknown) => unknown) => fn(m) };
  const service = new McpTokenService(repo as never, fakeAuthGate(), ALL_AREAS_ON, planService);
  return { service, repo, auditInsert, consentInsert, consentUpdate, tokenUpdate };
}

describe("McpTokenService audit trail (BE-06)", () => {
  it("records mcp_token.minted and an ai_access consent when a token is created", async () => {
    const { service, auditInsert, consentInsert } = buildTokenService();
    await service.createPatToken("u1", "Cursor");
    expect(auditInsert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", action: "mcp_token.minted" }),
    );
    expect(consentInsert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", kind: "ai_access", targetId: "tok_new" }),
    );
  });

  it("records the granted scopes, expiry and staging choice on the mint audit row", async () => {
    const { service, auditInsert } = buildTokenService();
    await service.createPatToken("u1", "Reader");
    await service.createPatToken("u1", "Stager", { allowStaging: true, expiryDays: 30 });
    // Default mint: read only, the 90-day default expiry, staging off.
    expect(auditInsert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        metadata: {
          scopes: ["mcp:read:anonymized"],
          expiryDays: 90,
          allowStaging: false,
        },
      }),
    );
    // Opted in: write:stage added, 30 days as asked, staging on.
    expect(auditInsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        metadata: {
          scopes: ["mcp:read:anonymized", "write:stage"],
          expiryDays: 30,
          allowStaging: true,
        },
      }),
    );
  });

  it("names each granted scope in the AI-access consent's version", async () => {
    const { service, consentInsert } = buildTokenService();
    await service.createPatToken("u1", "Reader");
    // The consent records what was agreed to: the granted scopes, comma-separated.
    expect(consentInsert).toHaveBeenCalledWith(
      expect.objectContaining({ version: "mcp:read:anonymized" }),
    );
  });

  it("records mcp_token.revoked and withdraws the consent when a token is revoked", async () => {
    const { service, repo, auditInsert, consentUpdate, tokenUpdate } = buildTokenService();
    Object.assign(repo, {
      findOne: vi.fn(async () => ({ id: "tok_1", userId: "u1", revokedAt: null })),
    });
    await service.revokeToken("u1", "tok_1");
    expect(tokenUpdate).toHaveBeenCalled();
    expect(auditInsert).toHaveBeenCalledWith(
      expect.objectContaining({ action: "mcp_token.revoked" }),
    );
    expect(consentUpdate).toHaveBeenCalled();
  });

  it("writes nothing when the token is already revoked", async () => {
    const { service, repo, auditInsert, consentUpdate, tokenUpdate } = buildTokenService();
    Object.assign(repo, {
      findOne: vi.fn(async () => ({
        id: "tok_1",
        userId: "u1",
        revokedAt: new Date(),
      })),
    });
    await expect(service.revokeToken("u1", "tok_1")).resolves.toEqual({ success: true });
    expect(tokenUpdate).not.toHaveBeenCalled();
    expect(auditInsert).not.toHaveBeenCalled();
    expect(consentUpdate).not.toHaveBeenCalled();
  });
});

describe("McpTokenService.createPatToken lifecycle rules (E20-N16)", () => {
  it("defaults expiry to 90 days when none is given", async () => {
    const { service } = buildTokenService();
    const before = Date.now();
    const res = await service.createPatToken("u1", "Cursor");
    const days = ((res.expiresAt as Date).getTime() - before) / 86_400_000;
    expect(days).toBeGreaterThan(89.99);
    expect(days).toBeLessThan(90.01);
  });

  it.each([7, 30, 90, 365])("accepts %i days", async (d) => {
    const { service } = buildTokenService();
    const res = await service.createPatToken("u1", "Cursor", { expiryDays: d });
    expect(res.expiresAt).toBeInstanceOf(Date);
  });

  it.each([null, 0, -1, 1, 45, 366, Number.NaN])("rejects expiryDays %s with 400", async (d) => {
    const { service, repo } = buildTokenService();
    await expect(service.createPatToken("u1", "Cursor", { expiryDays: d })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repo.save).not.toHaveBeenCalled();
  });

  it("trims the name and rejects empty or over-64-character names", async () => {
    const { service } = buildTokenService();
    const ok = await service.createPatToken("u1", "  Cursor  ");
    expect(ok.name).toBe("Cursor");
    await expect(service.createPatToken("u1", "   ")).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createPatToken("u1", "x".repeat(65))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const max = await service.createPatToken("u1", "x".repeat(64));
    expect(max.name).toHaveLength(64);
  });

  it("accepts anonymizeInstitutions for older clients but always stores the token anonymised", async () => {
    // AI data access (20 Dec 2026): the user's showPersonalDetails decides per request, so the
    // field decides nothing. A non-boolean is still a 400.
    const { service } = buildTokenService();
    const off = await service.createPatToken("u1", "Cursor", { anonymizeInstitutions: false });
    const on = await service.createPatToken("u1", "A", { anonymizeInstitutions: true });
    const omitted = await service.createPatToken("u1", "B");
    expect([off, on, omitted].map((t) => t.anonymizeInstitutions)).toEqual([true, true, true]);
    // A request body as it arrives, untyped: the string is not a boolean.
    const notBoolean: { anonymizeInstitutions?: boolean } = JSON.parse(
      '{ "anonymizeInstitutions": "no" }',
    );
    await expect(service.createPatToken("u1", "C", notBoolean)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe("McpTokenService.createPatToken name hygiene (E20-N16)", () => {
  it.each(["a\u0000b", "a\nb", "a\u200bb", "a\u202eb", "a\u2028b", "a\u2029b"])(
    "rejects control or invisible characters in %j",
    async (n) => {
      const { service } = buildTokenService();
      await expect(service.createPatToken("u1", n)).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it("normalises the name to NFC", async () => {
    const { service } = buildTokenService();
    const res = await service.createPatToken("u1", "Cafe\u0301");
    expect(res.name).toBe("Caf\u00e9");
  });
});

describe("McpTokenService.createPatToken type guards (E20-N16)", () => {
  it.each([undefined, null, 5, {}, ["a"]])("rejects non-string name %s with 400", async (n) => {
    const { service } = buildTokenService();
    await expect(service.createPatToken("u1", n as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each(["90", "7", true, {}])("rejects non-number expiryDays %s with 400", async (d) => {
    const { service } = buildTokenService();
    await expect(
      service.createPatToken("u1", "A", { expiryDays: d as never }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each(["false", "true", 0, 1, null])(
    "rejects non-boolean anonymizeInstitutions %s with 400",
    async (a) => {
      const { service } = buildTokenService();
      await expect(
        service.createPatToken("u1", "A", { anonymizeInstitutions: a as never }),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});

describe("McpTokenService write:stage opt-in (E17 re-plan PR D)", () => {
  it("the contract's scope string matches the MCP package's (one value, two exports)", () => {
    expect(ContractWriteStageScope).toBe(WRITE_STAGE_SCOPE);
    expect(WRITE_STAGE_SCOPE).toBe("write:stage");
  });

  it("is off by default: read only", async () => {
    const { service } = buildTokenService();
    expect((await service.createPatToken("u1", "Reader")).scopes).toEqual(["mcp:read:anonymized"]);
    expect(
      (await service.createPatToken("u1", "Reader", { allowStaging: false })).scopes,
    ).not.toContain("write:stage");
  });

  it("adds write:stage, and nothing else, when allowStaging is true", async () => {
    const { service, repo } = buildTokenService();
    const res = await service.createPatToken("u1", "Stager", { allowStaging: true });
    expect(res.scopes).toEqual(["mcp:read:anonymized", "write:stage"]);
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ scopes: ["mcp:read:anonymized", "write:stage"] }),
    );
  });

  it.each(["true", 1, null])("rejects a non-boolean allowStaging (%s) with 400", async (v) => {
    const { service, repo } = buildTokenService();
    await expect(
      service.createPatToken("u1", "Stager", { allowStaging: v as never }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });
});

describe("McpTokenService Flump Plus paywall", () => {
  it("refuses createPatToken before validating or writing when requirePlus throws", async () => {
    const requirePlus = vi
      .fn()
      .mockRejectedValue(new ForbiddenException({ code: "plus_required", message: "Plus" }));
    const { service, repo, auditInsert } = buildTokenService(allowAllPlanService({ requirePlus }));
    await expect(service.createPatToken("u1", "Cursor")).rejects.toThrow(ForbiddenException);
    expect(requirePlus).toHaveBeenCalledWith("u1");
    expect(repo.save).not.toHaveBeenCalled();
    expect(auditInsert).not.toHaveBeenCalled();
  });
});

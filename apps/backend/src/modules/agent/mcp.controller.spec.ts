import type { AiDataSet } from "@flump/api-contract";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ParseUUIDPipe,
} from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import { McpKillSwitchGuard } from "../../auth/mcp-access";
import { caught } from "../../testing/caught";
import { aiDataAccessRequiredException } from "../ai-data-access/ai-data-access.service";
import { McpPatGuard } from "./mcp-pat.guard";
import type { McpTokenService } from "./mcp-token.service";
import { McpController } from "./mcp.controller";
import type { McpService } from "./mcp.service";

const guardsOf = (method: keyof McpController) =>
  Reflect.getMetadata("__guards__", McpController.prototype[method]) as Array<unknown>;

/** AI data access for the transport tests, which never mint a token: nothing shared. */
const NOTHING_SHARED = {
  assertAnyShared: vi.fn(async (): Promise<Array<AiDataSet>> => {
    throw aiDataAccessRequiredException();
  }),
};

describe("McpController", () => {
  const mockMcpService = {
    getHttpHandler: vi.fn().mockReturnValue({
      handleExpressRequest: vi.fn().mockResolvedValue(undefined),
    }),
    getContextPack: vi.fn().mockResolvedValue({
      pack: { metadata: { isAnonymized: true } },
      markdown: "# Flump Context Pack",
    }),
  } as unknown as McpService;

  const mockTokenService = {
    listTokensPage: vi.fn().mockResolvedValue({
      items: [
        {
          id: "tok_1",
          name: "Claude Desktop",
          tokenPrefix: ["flump", "pat", "ab12...ef34"].join("_"),
          isRevoked: false,
          totalToolCalls: 5,
        },
      ],
      nextCursor: "next-page-cursor",
    }),
    createPatToken: vi.fn().mockResolvedValue({
      id: "tok_2",
      name: "Cursor AI",
      rawToken: "flump_pat_abcdef1234567890abcdef1234567890",
      tokenPrefix: "flump_pat_abcd...7890",
    }),
    revokeToken: vi.fn().mockResolvedValue({ success: true }),
  } as unknown as McpTokenService;

  const mockAudit = {
    listForToken: vi.fn().mockResolvedValue({ items: [], nextCursor: "next-activity-cursor" }),
  };
  let sharedSets: Array<AiDataSet> = ["budget"];
  const mockAiDataAccess = {
    assertAnyShared: vi.fn(async () => {
      if (sharedSets.length === 0) {
        throw aiDataAccessRequiredException();
      }
      return sharedSets;
    }),
  };
  const controller = new McpController(
    mockMcpService,
    mockTokenService,
    mockAudit as never,
    mockAiDataAccess,
  );
  const TOKEN_ID = "00000000-0000-4000-8000-000000000001";

  it("refuses to make a token with 409 ai_data_access_required while nothing is shared", async () => {
    sharedSets = [];
    vi.mocked(mockTokenService.createPatToken).mockClear();
    const error = await caught(
      controller.createToken({ user: { id: "u_1" } }, { name: "Nothing shared" }),
      ConflictException,
    );
    expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
    expect(mockAiDataAccess.assertAnyShared).toHaveBeenLastCalledWith("u_1");
    expect(mockTokenService.createPatToken).not.toHaveBeenCalled();
    sharedSets = ["budget"];
  });

  it("passes allowStaging through to the token service (default left to the service)", async () => {
    await controller.createToken({ user: { id: "u_1" } }, { name: "Stager", allowStaging: true });
    expect(mockTokenService.createPatToken).toHaveBeenLastCalledWith("u_1", "Stager", {
      expiryDays: undefined,
      anonymizeInstitutions: undefined,
      allowStaging: true,
    });
  });

  it("activity: returns the owner's page with the parsed limit and cursor", async () => {
    (mockTokenService as unknown as { ownsToken: unknown }).ownsToken = vi
      .fn()
      .mockResolvedValue(true);
    const res = { setHeader: vi.fn() };
    const events = await controller.getActivity(
      { user: { id: "u_1" } },
      TOKEN_ID,
      { limit: "10", cursor: "abc_DEF-123" },
      res as never,
    );
    expect(mockAudit.listForToken).toHaveBeenLastCalledWith("u_1", TOKEN_ID, {
      limit: 10,
      cursor: "abc_DEF-123",
    });
    // Like every other list (BE-16, N10): the body is the rows, the cursor is a header.
    expect(events).toEqual([]);
    expect(res.setHeader).toHaveBeenCalledWith("X-Next-Cursor", "next-activity-cursor");
  });

  it("activity: another user's token is a 404 and reads nothing", async () => {
    (mockTokenService as unknown as { ownsToken: unknown }).ownsToken = vi
      .fn()
      .mockResolvedValue(false);
    mockAudit.listForToken.mockClear();
    await expect(controller.getActivity({ user: { id: "u_2" } }, TOKEN_ID, {})).rejects.toThrow(
      "not found",
    );
    expect(mockAudit.listForToken).not.toHaveBeenCalled();
  });

  it("activity: rejects a limit over 500 or a bad cursor with 400", async () => {
    for (const query of [
      { limit: "501" },
      { limit: "0" },
      { cursor: "not a cursor" },
      { cursor: "" },
    ]) {
      await expect(
        controller.getActivity({ user: { id: "u_1" } }, TOKEN_ID, query),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it("activity: session auth only, with a UUID param", () => {
    const guards = Reflect.getMetadata("__guards__", McpController.prototype.getActivity);
    expect(guards).toEqual([AuthGuard]);
  });

  it("lists active AI connection tokens", async () => {
    const res = { setHeader: vi.fn() };
    const tokens = await controller.listTokens(
      { user: { id: "u_1" } },
      { limit: "10" },
      res as never,
    );
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.name).toBe("Claude Desktop");
    expect(mockTokenService.listTokensPage).toHaveBeenLastCalledWith("u_1", { limit: 10 });
    expect(res.setHeader).toHaveBeenCalledWith("X-Next-Cursor", "next-page-cursor");
  });

  it("creates a new PAT token", async () => {
    const res = await controller.createToken(
      { user: { id: "u_1" } },
      { name: "Cursor AI", expiryDays: 90, anonymizeInstitutions: true },
    );
    expect(res.rawToken).toBeDefined();
    expect(res.name).toBe("Cursor AI");
  });

  it("surfaces the service's BadRequestException as a 400", async () => {
    vi.mocked(mockTokenService.createPatToken).mockRejectedValueOnce(
      new BadRequestException("Token expiry must be one of 7, 30, 90, 365 days."),
    );
    const err: unknown = await controller
      // @ts-expect-error -- expiryDays is a number or absent, and this test sends null to check the refusal surfaces
      .createToken({ user: { id: "u_1" } }, { name: "x", expiryDays: null })
      .catch((error: unknown) => error);
    expect(err).toBeInstanceOf(BadRequestException);
    if (!(err instanceof BadRequestException)) {
      throw new Error("expected a BadRequestException");
    }

    expect(err.getStatus()).toBe(400);
  });

  it("revokes an active token", async () => {
    const res = await controller.revokeToken({ user: { id: "u_1" } }, "tok_1");
    expect(res.success).toBe(true);
  });

  it("exports the offline context pack", async () => {
    const res = await controller.getContextPack({ user: { id: "u_1" } }, "true");
    expect(res.markdown).toBeDefined();
  });

  describe("guard wiring (E29-T8)", () => {
    it("gates token creation and the context pack in order: kill switch, then auth", () => {
      // The allow-list is the connectAi rollout flag's ceiling now: the feature gate checks both.
      const expected = [McpKillSwitchGuard, AuthGuard];
      expect(guardsOf("createToken")).toEqual(expected);
      expect(guardsOf("getContextPack")).toEqual(expected);
    });

    it("puts only the kill switch on both /mcp handlers (the handler owns auth)", () => {
      for (const method of ["handleMcpPost", "handleMcpGet"] as const) {
        expect(guardsOf(method)).toEqual([McpKillSwitchGuard]);
      }
    });

    it("leaves list and revoke ungated so users can always revoke", () => {
      for (const method of ["listTokens", "revokeToken"] as const) {
        const guards = guardsOf(method);
        expect(guards).toEqual([AuthGuard]);
        expect(guards).not.toContain(McpKillSwitchGuard);
      }
    });
  });

  it.each(["handleMcpPost", "handleMcpGet"] as const)(
    "%s sends Cache-Control: no-store before the transport answers (E12 S7)",
    async (method) => {
      const order: Array<string> = [];
      const res = {
        setHeader: vi.fn((name: string, value: string) => order.push(`${name}: ${value}`)),
      };
      const handled = vi.fn(async () => {
        order.push("transport");
      });
      const service = { getHttpHandler: () => ({ handleExpressRequest: handled }) };
      const ctrl = new McpController(service as never, {} as never, {} as never, NOTHING_SHARED);
      await ctrl[method]({} as never, res as never);
      expect(order).toEqual(["Cache-Control: no-store", "transport"]);
    },
  );

  it("the revoke route validates its id as a UUID", () => {
    const params = Reflect.getMetadata(
      "__routeArguments__",
      McpController,
      "revokeToken",
    ) as Record<string, { data: string; pipes: Array<unknown> }>;
    const idArg = Object.values(params).find((a) => a.data === "id");
    expect(idArg?.pipes.some((p) => p instanceof ParseUUIDPipe)).toBe(true);
  });
});

const build = () => {
  const service = {
    getInput: vi.fn().mockResolvedValue({ token: {}, input: {} }),
    recordInputRead: vi.fn().mockResolvedValue(undefined),
  };
  const controller = new McpController(service as never, {} as never, {} as never, NOTHING_SHARED);
  return { controller, service, res: { setHeader: vi.fn() } };
};

const token = (scopes: Array<string>) => ({
  userId: "u_owner",
  tokenId: "00000000-0000-4000-8000-000000000001",
  scopes,
  anonymizeInstitutions: true,
  type: "pat" as const,
});

const request = (scopes: Array<string>) =>
  ({ mcpToken: token(scopes), headers: { "user-agent": "flump-mcp-stdio" } }) as never;

describe("McpController GET /mcp/input", () => {
  it("is guarded by the PAT guard only: a session token cannot reach it", () => {
    const guards = Reflect.getMetadata("__guards__", McpController.prototype.getInput);
    expect(guards).toEqual([McpPatGuard]);
    expect(guards).not.toContain(AuthGuard);
  });

  it("reads for the token's owner, taken from the verified token and nowhere else", async () => {
    const { controller, service, res } = build();
    await controller.getInput(request(["mcp:read:anonymized"]), res as never);
    expect(service.getInput).toHaveBeenCalledWith({
      token: token(["mcp:read:anonymized"]),
      clientName: "flump-mcp-stdio",
    });
    expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
  });

  it.each([[[]], [["write:stage"]]])(
    "refuses scopes %j with 403, records the denial and reads nothing",
    async (scopes) => {
      const { controller, service, res } = build();
      await expect(controller.getInput(request(scopes), res as never)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(service.getInput).not.toHaveBeenCalled();
      expect(service.recordInputRead).toHaveBeenCalledWith(
        expect.objectContaining({ token: token(scopes) }),
        expect.objectContaining({ outcome: "denied" }),
      );
    },
  );
});

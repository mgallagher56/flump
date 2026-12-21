import type { ExecutionContext } from "@nestjs/common";
import { HttpException } from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import { McpPatGuard } from "./mcp-pat.guard";
import type { McpService } from "./mcp.service";

const contextFor = (req: object, res: object) =>
  ({ switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) }) as ExecutionContext;

const guardWith = (outcome: object) => {
  const authenticateExpress = vi.fn().mockResolvedValue(outcome);
  const service = { getHttpHandler: () => ({ authenticateExpress }) } as unknown as McpService;
  return { guard: new McpPatGuard(service), authenticateExpress };
};

describe("McpPatGuard", () => {
  it("puts the verified token on the request and lets it through", async () => {
    const token = {
      userId: "u1",
      tokenId: "t1",
      scopes: [],
      anonymizeInstitutions: true,
      type: "pat",
    };
    const { guard, authenticateExpress } = guardWith({ ok: true, token });
    const req: { mcpToken?: unknown } = {};
    await expect(guard.canActivate(contextFor(req, {}))).resolves.toBe(true);
    expect(req.mcpToken).toBe(token);
    // PAT only: the handler refuses a JWT before the OAuth adapter can resolve it (no row, no audit).
    expect(authenticateExpress).toHaveBeenCalledWith(req, undefined, { patOnly: true });
  });

  it.each([
    [
      401,
      { error: "mcp_auth_error", message: "Not recognised." },
      { "WWW-Authenticate": "Bearer" },
      undefined,
    ],
    [
      429,
      { error: "rate_limit_exceeded", message: "Slow down." },
      { "Retry-After": "12" },
      undefined,
    ],
    [503, { error: "mcp_disabled", message: "Unavailable." }, undefined, "mcp_disabled"],
    [
      403,
      { error: "origin_not_allowed", message: "Origin not allowed." },
      undefined,
      "origin_not_allowed",
    ],
  ])(
    "refuses with the handler's %i, its headers and no token on the request",
    async (status, body, headers, code) => {
      const { guard } = guardWith({ ok: false, status, body, ...(headers && { headers }) });
      const req: { mcpToken?: unknown } = {};
      const setHeader = vi.fn();
      const err: unknown = await guard
        .canActivate(contextFor(req, { setHeader }))
        .catch((error: unknown) => error);
      expect(err).toBeInstanceOf(HttpException);
      if (!(err instanceof HttpException)) {
        throw new Error("expected a HttpException");
      }
      expect(err.getStatus()).toBe(status);
      const response = err.getResponse() as { error?: string; message: string };
      expect(response.message).toBe(body.message);
      // 401 and 429 take the API's own code for the status; named refusals keep theirs.
      expect(response.error).toBe(code);
      for (const [name, value] of Object.entries(headers ?? {})) {
        expect(setHeader).toHaveBeenCalledWith(name, value);
      }
      expect(req.mcpToken).toBeUndefined();
    },
  );

  it("refuses an OAuth access token with 401: these routes take a personal access token only", async () => {
    const token = {
      userId: "u1",
      connectionId: "c1",
      scopes: ["mcp:read:anonymized"],
      anonymizeInstitutions: true,
      type: "oauth",
    };
    const { guard } = guardWith({ ok: true, token });
    const req = {};
    const err: unknown = await guard
      .canActivate(contextFor(req, {}))
      .catch((error: unknown) => error);
    if (!(err instanceof HttpException)) {
      throw new Error("expected a HttpException");
    }
    expect(err.getStatus()).toBe(401);
    expect("mcpToken" in req).toBe(false);
  });
});

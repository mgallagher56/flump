import "reflect-metadata";
import { OAUTH_SCOPES_SUPPORTED } from "@flump/mcp";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RecentLoginGuard } from "../../auth/recent-login";
import { caught } from "../../testing/caught";
import { McpConnectionsController } from "./mcp-connections.controller";

const METADATA = {
  resource: "https://api.flump.example/mcp",
  authorization_servers: ["https://flump.authkit.example"],
  bearer_methods_supported: ["header"],
  scopes_supported: [...OAUTH_SCOPES_SUPPORTED],
};

const CONNECTION = {
  id: "0b6f4e1a-9c2d-4e3f-a1b2-c3d4e5f60712",
  updatedAt: new Date("2026-12-21T09:00:00.123Z"),
};

const serviceStub = () => ({
  listPage: vi.fn(),
  revoke: vi.fn(),
  approve: vi.fn().mockResolvedValue(CONNECTION),
});

const redirectUrl = "https://signin.flump.example/continue";
const signInsStub = () => ({ approve: vi.fn().mockResolvedValue({ redirectUrl }) });

const controllerWith = (
  metadata: typeof METADATA | null,
  connections: ReturnType<typeof serviceStub> = serviceStub(),
  signIns = signInsStub(),
) => new McpConnectionsController({ getOAuthMetadata: () => metadata }, connections, signIns);

const req: AuthenticatedRequest = Object.assign(Object.create(null), { user: { id: "user_1" } });

const guardsOf = (name: keyof McpConnectionsController): string => {
  const guards: unknown = Reflect.getMetadata(
    GUARDS_METADATA,
    McpConnectionsController.prototype[name],
  );
  if (!Array.isArray(guards)) {
    return "none";
  }
  return guards
    .map((guard) =>
      guard === AuthGuard ? "session" : guard === RecentLoginGuard ? "recent sign-in" : "other",
    )
    .join(", ");
};

describe("McpConnectionsController", () => {
  it("approves a sign-in for the signed-in person only, and nothing but the two values", async () => {
    const signIns = signInsStub();
    const controller = controllerWith(METADATA, serviceStub(), signIns);
    const body = { externalAuthId: "01ABC", clientId: "https://claude.ai/oauth/meta.json" };
    expect(await controller.approveSignIn(req, body)).toEqual({ redirectUrl });
    expect(signIns.approve.mock.calls).toEqual([["user_1", body]]);
    expect(guardsOf("approveSignIn")).toBe("session, recent sign-in");
    for (const bad of [
      undefined,
      { ...body, userId: "user_2" },
      { ...body, externalAuthId: "a b" },
      { ...body, clientId: "x".repeat(513) },
    ]) {
      await expect(controller.approveSignIn(req, bad)).rejects.toThrow(BadRequestException);
    }
    expect(signIns.approve).toHaveBeenCalledTimes(1);
  });

  it("serves the metadata on every discovery path while OAuth is on", () => {
    const controller = controllerWith(METADATA);
    expect(controller.getProtectedResourceMetadata()).toEqual(METADATA);
    expect(controller.getProtectedResourceMetadataForMcp()).toEqual(METADATA);
    expect(controller.getProtectedResourceMetadataForV1Mcp()).toEqual(METADATA);
  });

  it("answers 404 on every discovery path while OAuth is off", async () => {
    const controller = controllerWith(null);
    for (const call of [
      () => controller.getProtectedResourceMetadata(),
      () => controller.getProtectedResourceMetadataForMcp(),
      () => controller.getProtectedResourceMetadataForV1Mcp(),
    ]) {
      await caught(Promise.resolve().then(call), NotFoundException);
    }
  });

  it("approves for the signed-in person only, with the ETag of the result", async () => {
    const connections = serviceStub();
    const setHeader = vi.fn();
    await expect(
      controllerWith(METADATA, connections).approve(
        req,
        CONNECTION.id,
        {},
        Object.assign(Object.create(null), { setHeader }),
      ),
    ).resolves.toBe(CONNECTION);
    expect(connections.approve).toHaveBeenCalledWith("user_1", CONNECTION.id);
    expect(setHeader).toHaveBeenCalledWith("ETag", '"2026-12-21T09:00:00.123Z"');
  });

  it("refuses an approval that carries a setting, before the service is asked", async () => {
    const connections = serviceStub();
    await caught(
      controllerWith(METADATA, connections).approve(req, CONNECTION.id, { allowProposals: true }),
      BadRequestException,
    );
    expect(connections.approve).not.toHaveBeenCalled();
  });

  it("puts the list, approve and revoke behind the session AuthGuard, and discovery behind none", () => {
    expect(guardsOf("list")).toBe("session");
    expect(guardsOf("approve")).toBe("session, recent sign-in");
    expect(guardsOf("revoke")).toBe("session");
    expect(guardsOf("getProtectedResourceMetadata")).toBe("none");
    expect(guardsOf("getProtectedResourceMetadataForMcp")).toBe("none");
  });
});

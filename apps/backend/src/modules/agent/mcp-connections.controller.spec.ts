import "reflect-metadata";
import { OAUTH_SCOPES_SUPPORTED } from "@flump/mcp";
import {
  BadRequestException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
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
  setAllowProposals: vi.fn().mockResolvedValue(CONNECTION),
});

const controllerWith = (
  metadata: typeof METADATA | null,
  connections: ReturnType<typeof serviceStub> = serviceStub(),
) => new McpConnectionsController({ getOAuthMetadata: () => metadata }, connections);

const req: AuthenticatedRequest = Object.assign(Object.create(null), { user: { id: "user_1" } });

/** The route's guards: "session" for exactly the AuthGuard, "none" for no guard, else "other". */
const guardsOf = (name: keyof McpConnectionsController): "session" | "none" | "other" => {
  const guards: unknown = Reflect.getMetadata(
    GUARDS_METADATA,
    McpConnectionsController.prototype[name],
  );
  if (guards === undefined) {
    return "none";
  }
  return Array.isArray(guards) && guards.length === 1 && guards[0] === AuthGuard
    ? "session"
    : "other";
};

describe("McpConnectionsController", () => {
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

  it("passes the proposals switch and the If-Match version to the service", async () => {
    const connections = serviceStub();
    await controllerWith(METADATA, connections).update(
      req,
      CONNECTION.id,
      { allowProposals: true },
      '"2026-12-21T09:00:00.123Z"',
    );
    expect(connections.setAllowProposals).toHaveBeenCalledWith(
      "user_1",
      CONNECTION.id,
      true,
      new Date("2026-12-21T09:00:00.123Z"),
    );
    await controllerWith(METADATA, connections).update(req, CONNECTION.id, {
      allowProposals: false,
    });
    expect(connections.setAllowProposals).toHaveBeenLastCalledWith(
      "user_1",
      CONNECTION.id,
      false,
      undefined,
    );
  });

  it("refuses a bad body (400) and an unreadable If-Match (412) before the service is asked", async () => {
    const connections = serviceStub();
    const controller = controllerWith(METADATA, connections);
    await caught(
      controller.update(req, CONNECTION.id, { allowProposals: "yes" }),
      BadRequestException,
    );
    await caught(
      controller.update(req, CONNECTION.id, { allowProposals: true }, "not-an-etag"),
      PreconditionFailedException,
    );
    expect(connections.setAllowProposals).not.toHaveBeenCalled();
  });

  it("puts the list, approve, update and revoke behind the session AuthGuard, and discovery behind none", () => {
    expect(guardsOf("list")).toBe("session");
    expect(guardsOf("approve")).toBe("session");
    expect(guardsOf("update")).toBe("session");
    expect(guardsOf("revoke")).toBe("session");
    expect(guardsOf("getProtectedResourceMetadata")).toBe("none");
    expect(guardsOf("getProtectedResourceMetadataForMcp")).toBe("none");
  });
});

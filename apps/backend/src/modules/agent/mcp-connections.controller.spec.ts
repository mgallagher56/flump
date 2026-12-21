import "reflect-metadata";
import { OAUTH_SCOPES_SUPPORTED } from "@flump/mcp";
import { NotFoundException } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import { caught } from "../../testing/caught";
import { McpConnectionsController } from "./mcp-connections.controller";

const METADATA = {
  resource: "https://api.flump.example/mcp",
  authorization_servers: ["https://flump.authkit.example"],
  bearer_methods_supported: ["header"],
  scopes_supported: [...OAUTH_SCOPES_SUPPORTED],
};

const controllerWith = (metadata: typeof METADATA | null) =>
  new McpConnectionsController(
    { getOAuthMetadata: () => metadata },
    { listPage: vi.fn(), revoke: vi.fn() },
  );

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

  it("puts the list and revoke behind the session AuthGuard, and discovery behind none", () => {
    expect(guardsOf("list")).toBe("session");
    expect(guardsOf("revoke")).toBe("session");
    expect(guardsOf("getProtectedResourceMetadata")).toBe("none");
    expect(guardsOf("getProtectedResourceMetadataForMcp")).toBe("none");
  });
});

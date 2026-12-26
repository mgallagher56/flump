import "reflect-metadata";
import { describe, expect, it, vi } from "vite-plus/test";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RATE_LIMIT_CLASS } from "../../security/rate-limit.decorator";
import { AiDataAccessController } from "./ai-data-access.controller";

describe("AiDataAccessController rate limits", () => {
  it("names the write class on PUT /ai-data-access", () => {
    expect(Reflect.getMetadata(RATE_LIMIT_CLASS, AiDataAccessController.prototype.update)).toBe(
      "write",
    );
  });

  it("leaves GET /ai-data-access on the read default", () => {
    expect(
      Reflect.getMetadata(RATE_LIMIT_CLASS, AiDataAccessController.prototype.get),
    ).toBeUndefined();
  });
});

describe("AiDataAccessController saves", () => {
  it("hands the service who is asking and when they signed in", async () => {
    const saved = { dataSets: [], showPersonalDetails: false, version: 1, updatedAt: null };
    const update = vi.fn().mockResolvedValue(saved);
    const user = { id: "user_1", authTime: 1_798_000_000 };
    const req: AuthenticatedRequest = Object.assign(Object.create(null), { user });
    const body = { dataSets: [], showPersonalDetails: false, version: 0 };
    const controller = new AiDataAccessController(Object.assign(Object.create(null), { update }));
    expect(await controller.update(req, body)).toBe(saved);
    expect(update).toHaveBeenCalledExactlyOnceWith(user, body, undefined);
  });
});

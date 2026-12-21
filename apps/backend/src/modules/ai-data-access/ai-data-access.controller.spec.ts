import "reflect-metadata";
import { describe, expect, it } from "vite-plus/test";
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

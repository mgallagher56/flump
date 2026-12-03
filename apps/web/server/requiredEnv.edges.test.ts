// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { assertProductionEnv } from "./requiredEnv";

describe("assertProductionEnv without NODE_ENV", () => {
  it("does nothing when NODE_ENV is not set at all", () => {
    expect(() => assertProductionEnv({})).not.toThrow();
  });
});

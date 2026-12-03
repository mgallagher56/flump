// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  clearOnboardingSeed as rootClear,
  ONBOARDING_SEED_STORAGE_KEY as rootKey,
} from "./index.js";
import { clearOnboardingSeed, ONBOARDING_SEED_STORAGE_KEY } from "./onboarding-seed.js";
import { clearOnboardingSeed as persistenceClear } from "./persistence.js";

describe("the onboarding seed entry", () => {
  it("hands out the same key and clear as the package root and persistence", () => {
    expect(ONBOARDING_SEED_STORAGE_KEY).toBe("flump_onboarding_seed");
    expect(rootKey).toBe(ONBOARDING_SEED_STORAGE_KEY);
    expect(rootClear).toBe(clearOnboardingSeed);
    expect(persistenceClear).toBe(clearOnboardingSeed);
  });
});

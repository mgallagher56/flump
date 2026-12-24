import { describe, expect, it } from "vite-plus/test";
import { INTRO_KEYS, isIntroKey, isSetUpDue } from "./intro.js";
import { UpdateProfileRequest } from "./update-profile.js";

const updateAccepts = (introsSeen: unknown) =>
  UpdateProfileRequest.safeParse({ introsSeen }).success;

describe("isSetUpDue", () => {
  it("only until set-up is finished or left", () => {
    expect(isSetUpDue({ onboardingCompleted: false, introsSeen: ["tour"] })).toBe(true);
    expect(isSetUpDue({ onboardingCompleted: false })).toBe(true);
    expect(isSetUpDue({ onboardingCompleted: false, introsSeen: ["tour", "setup"] })).toBe(false);
    expect(isSetUpDue({ onboardingCompleted: true, introsSeen: [] })).toBe(false);
    expect(isSetUpDue({})).toBe(false);
    expect(isSetUpDue(null)).toBe(false);
  });
});

describe("intro keys", () => {
  it("are the tour, set-up and one per optional section", () => {
    expect(INTRO_KEYS).toEqual([
      "tour",
      "setup",
      "tax",
      "mortgage",
      "landlord",
      "invoicing",
      "aiSetUp",
    ]);
  });

  it("isIntroKey accepts only known keys", () => {
    expect(isIntroKey("tour")).toBe(true);
    expect(isIntroKey("landlord")).toBe(true);
    expect(isIntroKey("budget")).toBe(false);
    expect(isIntroKey(1)).toBe(false);
  });

  it("the profile update takes known intros, each once", () => {
    expect(updateAccepts([])).toBe(true);
    expect(updateAccepts(["tour", "tax", "mortgage", "landlord", "invoicing"])).toBe(true);
    expect(updateAccepts(["tour", "tour"])).toBe(false);
    expect(updateAccepts(["welcome"])).toBe(false);
    expect(updateAccepts(null)).toBe(false);
  });
});

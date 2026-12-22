import { describe, expect, it } from "vite-plus/test";
import { INTRO_KEYS, isIntroKey } from "./intro.js";
import { UpdateProfileRequest } from "./profile.js";

const updateAccepts = (introsSeen: unknown) =>
  UpdateProfileRequest.safeParse({ introsSeen }).success;

describe("intro keys", () => {
  it("are the tour and one per optional section", () => {
    expect(INTRO_KEYS).toEqual(["tour", "tax", "mortgage", "landlord", "invoicing"]);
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

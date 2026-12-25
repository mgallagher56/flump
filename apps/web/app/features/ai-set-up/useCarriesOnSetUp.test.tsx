import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { forgetAiSetUpVisit, updateAiSetUpVisit } from "./aiSetUpVisit";
import { AI_SET_UP_OPEN } from "./testing";
import { useCameFromSetUp, useCarriesOnSetUp } from "./useCarriesOnSetUp";

const { profile } = vi.hoisted(() => ({
  profile: { userId: "user_1", onboardingCompleted: true },
}));
vi.mock("~/hooks/useUserProfile", () => ({ useUserProfile: () => ({ profile }) }));

const Open = ({ children }: { children: ReactNode }) => (
  <RolloutFeaturesContext.Provider value={AI_SET_UP_OPEN}>
    {children}
  </RolloutFeaturesContext.Provider>
);
const read = (hook: () => boolean, isOpen = true) =>
  renderHook(hook, { wrapper: isOpen ? Open : undefined }).result.current;

describe("useCarriesOnSetUp", () => {
  afterEach(() => {
    forgetAiSetUpVisit();
    profile.onboardingCompleted = true;
  });

  it("takes people back after paying when set-up is unfinished, or they paid from it", () => {
    expect(read(useCarriesOnSetUp)).toBe(false);
    profile.onboardingCompleted = false;
    expect(read(useCarriesOnSetUp)).toBe(true);
    expect(read(useCameFromSetUp)).toBe(false);
    profile.onboardingCompleted = true;
    updateAiSetUpVisit("user_1", { agreed: true });
    expect(read(useCarriesOnSetUp)).toBe(true);
    expect(read(useCameFromSetUp)).toBe(true);
  });

  it("never says somebody came from a file that another person in this tab was bringing", () => {
    updateAiSetUpVisit("user_2", { agreed: true });
    expect(read(useCameFromSetUp)).toBe(false);
  });

  it("changes nothing while set-up with an AI app is closed", () => {
    profile.onboardingCompleted = false;
    updateAiSetUpVisit("user_1", { agreed: true });
    expect(read(useCarriesOnSetUp, false)).toBe(false);
    expect(read(useCameFromSetUp, false)).toBe(false);
  });
});

// @vitest-environment node
import { describe, expect, it, vi } from "vite-plus/test";
import {
  hasSeenIntro,
  introsSeenWith,
  ONBOARDING_ROUTE,
  homeRedirectFor,
  setupRouteFor,
  WELCOME_ROUTE,
} from "./introRoutes";

describe("introRoutes", () => {
  it("sends someone who has not seen the tour to it, and everyone else to set-up", () => {
    expect(WELCOME_ROUTE).toBe("/app/welcome");
    expect(setupRouteFor({ introsSeen: [] })).toBe(WELCOME_ROUTE);
    expect(setupRouteFor(null)).toBe(WELCOME_ROUTE);
    // Seeing a section intro is not seeing the tour.
    expect(setupRouteFor({ introsSeen: ["tax"] })).toBe(WELCOME_ROUTE);
    expect(setupRouteFor({ introsSeen: ["tax", "tour"] })).toBe(ONBOARDING_ROUTE);
  });

  it("knows which intros were seen", () => {
    expect(hasSeenIntro({ introsSeen: ["mortgage"] }, "mortgage")).toBe(true);
    expect(hasSeenIntro({ introsSeen: ["mortgage"] }, "landlord")).toBe(false);
    expect(hasSeenIntro({ introsSeen: null }, "tour")).toBe(false);
  });

  it("adds an intro once, keeping the order already saved", () => {
    expect(introsSeenWith({ introsSeen: ["tax"] }, "tour")).toEqual(["tax", "tour"]);
    expect(introsSeenWith({ introsSeen: ["tour", "tax"] }, "tour")).toEqual(["tour", "tax"]);
    expect(introsSeenWith(undefined, "invoicing")).toEqual(["invoicing"]);
  });
});

const open = () => Promise.resolve(["debt" as const, "splitCosts" as const]);

describe("homeRedirectFor", () => {
  const seen = { onboardingCompleted: false, introsSeen: ["tour"] };
  const groups = { ...seen, enabledPages: ["accounts", "splitCosts"] };

  it("opens Home once set-up is finished, without reading what is open", async () => {
    const read = vi.fn(open);
    expect(await homeRedirectFor(null, read)).toBeNull();
    expect(await homeRedirectFor({ onboardingCompleted: true }, read)).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it("opens Home with an area on that needs no figures, only while that area is open", async () => {
    expect(await homeRedirectFor(groups, open)).toBeNull();
    expect(await homeRedirectFor(groups, () => Promise.resolve(["debt"]))).toBe("/app/onboarding");
    expect(await homeRedirectFor(groups, () => Promise.resolve(null))).toBe("/app/onboarding");
  });

  it("otherwise goes to the tour until it is seen, then to set-up", async () => {
    expect(await homeRedirectFor({ ...groups, introsSeen: [] }, open)).toBe("/app/welcome");
    expect(await homeRedirectFor({ ...seen, enabledPages: ["accounts", "debt"] }, open)).toBe(
      "/app/onboarding",
    );
  });
});

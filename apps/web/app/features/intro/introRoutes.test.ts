// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  hasSeenIntro,
  introsSeenWith,
  ONBOARDING_ROUTE,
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

// @vitest-environment node
import type { FeatureKey } from "@flump/api-contract";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  canOfferFigures,
  hasSeenIntro,
  introsSeenWith,
  ONBOARDING_ROUTE,
  homeRedirectFor,
  setupRouteFor,
  WELCOME_ROUTE,
} from "./introRoutes";

const AI_OPEN: Array<FeatureKey> = ["aiSetUp", "connectAi", "imports", "plus"];

describe("introRoutes", () => {
  it("sends someone who has not seen the tour to it, and everyone else to set-up", () => {
    expect(WELCOME_ROUTE).toBe("/app/welcome");
    expect(setupRouteFor({ introsSeen: [] }, AI_OPEN)).toBe(WELCOME_ROUTE);
    expect(setupRouteFor(null, null)).toBe(WELCOME_ROUTE);
    // Seeing a section intro is not seeing the tour.
    expect(setupRouteFor({ introsSeen: ["tax"] }, AI_OPEN)).toBe(WELCOME_ROUTE);
    expect(setupRouteFor({ introsSeen: ["tax", "tour"] }, [])).toBe(ONBOARDING_ROUTE);
  });

  it("sets up with a choice only while every part of the AI set-up is open", () => {
    const seen = { introsSeen: ["tour"] };
    expect(setupRouteFor(seen, AI_OPEN)).toBe("/app/start");
    expect(setupRouteFor(seen, null)).toBe(ONBOARDING_ROUTE);
    for (const area of AI_OPEN) {
      const others = AI_OPEN.filter((one) => one !== area);
      expect(setupRouteFor(seen, others)).toBe(ONBOARDING_ROUTE);
    }
  });

  it("offers to bring figures in once set-up is finished, until it is put away", () => {
    const done = { onboardingCompleted: true, introsSeen: ["tour"] };
    expect(canOfferFigures(done, AI_OPEN, false)).toBe(true);
    expect(canOfferFigures({ ...done, onboardingCompleted: false }, AI_OPEN, false)).toBe(false);
    const away = { ...done, introsSeen: ["tour", "aiSetUp"] };
    expect(canOfferFigures(away, AI_OPEN, false)).toBe(false);
    expect(canOfferFigures(null, AI_OPEN, false)).toBe(false);
    expect(canOfferFigures(done, null, false)).toBe(false);
    expect(canOfferFigures(done, ["aiSetUp", "connectAi", "imports"], false)).toBe(false);
    expect(canOfferFigures(done, AI_OPEN, true)).toBe(false);
    expect(canOfferFigures(done, AI_OPEN, null)).toBe(false);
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

  it("goes to Clear view when it is chosen and open", async () => {
    const chosen = { onboardingCompleted: true, clearView: true };
    expect(await homeRedirectFor(chosen, () => Promise.resolve(["clearView"]))).toBe(
      "/app/clear-view",
    );
    expect(await homeRedirectFor(chosen, () => Promise.resolve([]))).toBeNull();
    expect(await homeRedirectFor(chosen, () => Promise.resolve(null))).toBeNull();
    // Set-up still due comes first.
    const due = { onboardingCompleted: false, introsSeen: ["tour"], clearView: true };
    expect(await homeRedirectFor(due, () => Promise.resolve(["clearView"]))).toBe(
      "/app/onboarding",
    );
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
    expect(await homeRedirectFor(seen, () => Promise.resolve(AI_OPEN))).toBe("/app/start");
    expect(await homeRedirectFor(groups, () => Promise.resolve([...AI_OPEN, "splitCosts"]))).toBe(
      null,
    );
  });
});

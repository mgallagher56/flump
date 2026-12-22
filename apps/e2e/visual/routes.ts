import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MARKETING_URL } from "../support/env";

export interface VisualRoute {
  /** Snapshot file stem, unique across the table. */
  name: string;
  /** Absolute URL, or a path on the web app. */
  url: string;
  /** Needs the seeded dev-session user. */
  signedIn: boolean;
  /** Runs after the page settles, to reach a state behind a click (for example a later step). */
  prepare?: (page: Page) => Promise<void>;
  /** HTTP status the page answers with; defaults to any status below 400. */
  expectedStatus?: number;
}

const web = (
  name: string,
  path: string,
  signedIn = true,
  prepare?: VisualRoute["prepare"],
): VisualRoute => ({
  name: `web-${name}`,
  url: path,
  signedIn,
  prepare,
});

/**
 * Opens the page's what-if zone (ScenarioZone) by its show label, where a forecaster lives. Open,
 * the toggle reads "Hide estimate".
 */
const openWhatIf =
  (showLabel: string): VisualRoute["prepare"] =>
  async (page) => {
    await page.getByRole("button", { name: showLabel }).click();
    await expect(page.getByRole("button", { name: "Hide estimate" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  };

const marketing = (name: string, path: string): VisualRoute => ({
  name: `marketing-${name}`,
  url: `${MARKETING_URL}${path}`,
  signedIn: false,
});

/**
 * Every signed-in screen, the signed-out tools index and one calculator in the
 * web app, plus the main marketing pages. Each one is shot at 375 and 1280 in light and dark.
 * Add a row here when a new top-level screen lands.
 */
export const VISUAL_ROUTES: ReadonlyArray<VisualRoute> = [
  web("dashboard", "/"),
  web("accounts", "/app/accounts"),
  web("accounts-history", "/app/accounts/history"),
  web("budget", "/app/budget"),
  web("debt", "/app/debt"),
  // The Forecast page merged into Savings (E16 F21): /app/forecast only redirects there, so the
  // view is Savings with its what-if forecaster open, not a second copy of web-savings.
  web("forecast", "/app/savings", true, openWhatIf("Show estimate: grow your savings")),
  web("mortgage", "/app/mortgage"),
  web("pension", "/app/pension"),
  // Setup is not here: the seeded user has finished it, so /app/onboarding sends them to the
  // dashboard (R3). The setup screens are covered by their Storybook stories (light, dark, a11y)
  // and walked end to end by tests/new-user-journey.spec.ts.
  web("profile", "/app/profile"),
  { ...web("not-found-app", "/app/not-a-page"), expectedStatus: 404 },
  { ...web("not-found", "/not-a-page", false), expectedStatus: 404 },
  web("retirement", "/app/retirement"),
  web("savings", "/app/savings"),
  web("self-assessment", "/app/self-assessment"),
  web("settings", "/app/settings"),
  web("take-home", "/app/take-home"),
  web("tools", "/tools", false),
  web("tools-100k-trap", "/tools/uk-100k-tax-trap-calculator", false),
  marketing("home", "/"),
  marketing("pricing", "/pricing"),
  marketing("feature-pay", "/features/pay"),
  marketing("features", "/features"),
  marketing("feature-accounts", "/features/accounts"),
  marketing("feature-debt-and-borrowing", "/features/debt-and-borrowing"),
  marketing("feature-savings-and-pension", "/features/savings-and-pension"),
  marketing("feature-budget", "/features/budget"),
  marketing("security", "/security"),
  marketing("how-we-check-our-figures", "/how-we-check-our-figures"),
  marketing("contact", "/contact"),
  { ...marketing("not-found", "/not-a-page"), expectedStatus: 404 },
  marketing("ai-connection", "/features/ai-connection"),
  marketing("privacy", "/privacy"),
  marketing("terms", "/terms"),
  marketing("cookies", "/cookies"),
  marketing("accessibility", "/accessibility"),
];

/**
 * The key pages that get a full-page screenshot (owner, 4 December 2026): one page per area of the
 * web app, one calculator, and the marketing home, pricing, features, one feature page and one
 * legal page. Components and page states are covered by the story screenshots instead
 * (stories tagged `visual`, apps/e2e/README.md "Visual regression"). Every other route still runs
 * the layout checks, at 375 only.
 */
export const SHOT_ROUTE_NAMES: ReadonlySet<string> = new Set([
  "web-dashboard",
  "web-accounts",
  "web-budget",
  "web-savings",
  "web-take-home",
  "web-tools-100k-trap",
  "marketing-home",
  "marketing-pricing",
  "marketing-features",
  "marketing-feature-pay",
  "marketing-privacy",
]);

/** Tags the renter-pass tests; the homeowner projects leave them out, the renter projects keep only them. */
export const RENTER_TAG = /@renter/;

/** Routes whose content depends on the household, shot again after the renter re-seed. */
const RENTER_ROUTE_NAMES = ["dashboard", "budget"].map((name) => `web-${name}`);

export const RENTER_ROUTES: ReadonlyArray<VisualRoute> = VISUAL_ROUTES.filter((route) =>
  RENTER_ROUTE_NAMES.includes(route.name),
);

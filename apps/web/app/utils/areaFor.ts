import type { OrbArea } from "@repo/ui";

/**
 * The area a path belongs to, as the approved prototype names them (W1 spec 4): it picks the page
 * header's orb images and is set as `data-area` on the app shell. Pay covers take-home, Self
 * Assessment, invoicing, Business and tax; pension covers retirement; anything unnamed is `other`.
 */
export function areaFor(pathname: string): OrbArea {
  if (pathname === "/" || pathname === "/app" || pathname === "/app/") {
    return "home";
  }
  const under = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  if (under("/app/accounts")) {
    return "accounts";
  }
  if (["/app/budget", "/app/year-plan", "/app/plan-a-change", "/app/split-costs"].some(under)) {
    return "budget";
  }
  if (
    under("/app/take-home") ||
    under("/app/self-assessment") ||
    under("/app/invoicing") ||
    under("/app/business") ||
    under("/app/tax")
  ) {
    return "pay";
  }
  if (under("/app/debt")) {
    return "debt";
  }
  if (under("/app/mortgage") || under("/app/mortgage-estimates")) {
    return "mortgage";
  }
  if (under("/app/savings")) {
    return "savings";
  }
  if (under("/app/pension") || under("/app/retirement")) {
    return "pension";
  }
  // The intro for new users is set-up's first part: the same focused flow, no orbs.
  if (under("/app/onboarding") || under("/app/welcome") || under("/app/start")) {
    return "onboarding";
  }
  if (under("/app/profile") || under("/app/settings")) {
    return "settings";
  }
  return "other";
}

/**
 * Whether the area's page header shows the drifting orbs: every area but Settings (A4) and
 * onboarding, which draws its own art and no page header.
 */
export function hasOrbs(area: OrbArea): boolean {
  return area !== "settings" && area !== "onboarding";
}

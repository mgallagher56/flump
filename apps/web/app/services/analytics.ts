import {
  hasGlobalPrivacyControl,
  installUmamiBeforeSend,
  referrerOrigin,
  trackUmamiEvent,
  trackUmamiPageView,
} from "@repo/ui/analytics";
import type { PrivacySignals, UmamiPayload } from "@repo/ui/analytics";
// Type only: the guides' text stays out of the entry bundle, which loads this module.
import type { LearnSlug } from "@repo/ui/learn";
// The slugs alone, with no guide text.
import { isLearnGuideSlug } from "@repo/ui/learn/slugs";
// The step ids alone, with none of the onboarding engine (tax and take-home code) behind them.
import { STEP_IDS } from "@flump/finance-engine/onboarding-steps";
import type { StepId } from "@flump/finance-engine/onboarding-steps";

/**
 * Counting visits in the app with Flump's own Umami (cookies statement "Counting visits", privacy
 * notice 0.11). The root adds the tracker only when it is configured (`umami.server.ts`); this is
 * the app's side: the hook every payload passes through, and the fixed list of named events. An
 * event's data comes only from fixed lists, never from a figure, an id, a name or typed text.
 */

/** Every named event the app sends, with the data each may carry. */
export type AppEvent =
  | { name: "setup-step"; data: { step: StepId } }
  | { name: "setup-done" }
  | { name: "check-in-done" }
  | { name: "ask-open" }
  | { name: "connect-ai-open" }
  | { name: "learn-open"; data: { guide: LearnSlug } };

export type AppEventName = AppEvent["name"];

/** The names, once, for tests and for refusing anything else at run time. */
export const APP_EVENT_NAMES: ReadonlyArray<AppEventName> = [
  "setup-step",
  "setup-done",
  "check-in-done",
  "ask-open",
  "connect-ai-open",
  "learn-open",
];

/** True when an event's data is from its fixed list (a value the types allow, checked again). */
function hasFixedData(event: AppEvent): boolean {
  switch (event.name) {
    case "setup-step":
      return (STEP_IDS as ReadonlyArray<string>).includes(event.data.step);
    case "learn-open":
      return isLearnGuideSlug(event.data.guide);
    default:
      return !("data" in event);
  }
}

/** Sends one named event when the tracker is on the page; otherwise does nothing. */
export function trackAppEvent(event: AppEvent): void {
  if (!APP_EVENT_NAMES.includes(event.name) || !hasFixedData(event)) {
    return;
  }
  trackUmamiEvent(event.name, "data" in event ? event.data : undefined);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMBER = /^\d+$/;
/** More than 24 characters of hex or base64 (and base64url) text. */
const LONG_TOKEN = /^[A-Za-z0-9+_-]{25,}={0,2}$/;

/**
 * True for a path segment that may identify a record: a UUID, a number, or more than 24
 * characters of hex or base64-like text. A long token holds a digit or both letter cases, so the
 * app's own words (`/learn/understanding-mortgages`) are kept.
 */
export function isIdSegment(segment: string): boolean {
  if (UUID.test(segment) || NUMBER.test(segment)) {
    return true;
  }
  return (
    LONG_TOKEN.test(segment) &&
    (/\d/.test(segment) || (/[a-z]/.test(segment) && /[A-Z]/.test(segment)))
  );
}

/** The path with every segment that may identify a record replaced by `:id`. */
export function maskPath(pathname: string): string {
  return pathname
    .split("/")
    .map((segment) => {
      let decoded = segment;
      try {
        decoded = decodeURIComponent(segment);
      } catch {
        // A malformed escape: judge it as written.
      }
      return isIdSegment(decoded) ? ":id" : segment;
    })
    .join("/");
}

/** The page address with its path masked and nothing after it; "" when not a URL. */
function maskUrl(raw: string | undefined): string | undefined {
  if (raw === undefined || raw === "") {
    return raw;
  }
  try {
    const url = new URL(raw, "https://app.invalid");
    const path = maskPath(url.pathname);
    return raw.startsWith("/") ? path : `${url.origin}${path}`;
  } catch {
    return "";
  }
}

/**
 * The `data-before-send` hook. Sends nothing under Global Privacy Control (the tracker honours only
 * Do Not Track) and nothing but page views and events. Masks ids in the address, blanks the title
 * (it can hold an account's name) and keeps only the referring site's origin.
 */
export function appBeforeSend(
  type: string,
  payload: UmamiPayload,
  nav: PrivacySignals | undefined = typeof navigator === "undefined" ? undefined : navigator,
): UmamiPayload | null {
  if (type !== "event" || hasGlobalPrivacyControl(nav)) {
    return null;
  }
  return {
    ...payload,
    url: maskUrl(payload.url),
    title: "",
    referrer: referrerOrigin(payload.referrer),
  };
}

/**
 * Installs the hook. Called once from `entry.client.tsx`, before any view is sent: the tracker
 * sends nothing by itself (`data-auto-track="false"`), only what `trackAppPageView` asks for.
 */
export function startVisitCounting(): void {
  installUmamiBeforeSend((type, payload) => appBeforeSend(type, payload));
}

/**
 * Sends one page view for `pathname` (the router's, so no query or hash), through the hook, which
 * masks ids and blanks the title. The first view on load keeps the tracker's referrer (cut to its
 * site by the hook); a move inside the app has none.
 */
export function trackAppPageView(pathname: string, firstView: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  trackUmamiPageView(`${window.location.origin}${pathname}`, firstView ? undefined : "");
}

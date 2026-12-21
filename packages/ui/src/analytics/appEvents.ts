/**
 * Counting visits in the apps (privacy notice 0.11): the fixed list of named events and the mask
 * that takes ids out of an address, shared by the web app (`apps/web/app/services/analytics.ts`)
 * and the phone app (`apps/mobile/src/analytics/visitCounting.ts`), so both send the same names and
 * the same masked paths. An event's data comes only from fixed lists, never from a figure, an id, a
 * name or typed text.
 *
 * Small on purpose: the web app's entry bundle loads it, so it carries the onboarding step ids and
 * the guide slugs alone, with no engine code and no guide text. The phone app reads it by path
 * (its `tsconfig.json` "paths"), so it must stay free of DOM and React.
 */
import { STEP_IDS } from "@flump/finance-engine/onboarding-steps";
import type { StepId } from "@flump/finance-engine/onboarding-steps";
// Type only: the guides' text stays out of every bundle that loads this module.
import type { LearnSlug } from "../learn/learnGuides";
// The slugs alone, with no guide text.
import { isLearnGuideSlug } from "../learn/learnSlugs";

/** Every named event the apps send, with the data each may carry. */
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

/**
 * True when the event may be sent: its name is on the list and its data, if any, is from its fixed
 * list. Checked at run time too, as untyped code could pass anything.
 */
export function isFixedAppEvent(event: AppEvent): boolean {
  return APP_EVENT_NAMES.includes(event.name) && hasFixedData(event);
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

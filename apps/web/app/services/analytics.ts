import {
  hasGlobalPrivacyControl,
  installUmamiBeforeSend,
  referrerOrigin,
  trackUmamiEvent,
  trackUmamiPageView,
} from "@repo/ui/analytics";
import type { PrivacySignals, UmamiPayload } from "@repo/ui/analytics";
import { isFixedAppEvent, maskPath } from "@repo/ui/analytics/app-events";
import type { AppEvent } from "@repo/ui/analytics/app-events";

/**
 * Counting visits in the app with Flump's own Umami (cookies statement "Counting visits", privacy
 * notice 0.11). The root adds the tracker only when it is configured (`umami.server.ts`); this is
 * the app's side: the hook every payload passes through, and the sending of named events. The
 * fixed list of events and the id mask are shared with the phone app (`@repo/ui/analytics/app-events`).
 */

/** Sends one named event when the tracker is on the page; otherwise does nothing. */
export function trackAppEvent(event: AppEvent): void {
  if (!isFixedAppEvent(event)) {
    return;
  }
  trackUmamiEvent(event.name, "data" in event ? event.data : undefined);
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

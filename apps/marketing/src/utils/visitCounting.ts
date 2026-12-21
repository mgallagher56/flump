import {
  hasGlobalPrivacyControl,
  installUmamiBeforeSend,
  trackUmamiEvent,
} from "@repo/ui/analytics";
import type { PrivacySignals, UmamiPayload } from "@repo/ui/analytics";
import { WAITLIST_LABEL, waitlistHref } from "./site";
import { canonicalPath } from "./toolSlugs";

/**
 * Counting visits on the marketing site with Flump's own Umami (cookies statement "Counting
 * visits"). The server adds the tracker's script tag only when it is configured
 * (`server/umami.ts`); this module is the site's side: the hook every payload passes through, and
 * the one custom event, `waitlist`. Both do nothing when the tracker is not on the page.
 */

/** A counted page: its canonical path (`/pricing`), or `other` for anything that is not a page. */
export const pageKey = (pathname: string): string => canonicalPath(pathname) ?? "other";

/**
 * The `data-before-send` hook. Sends nothing when the browser sends Global Privacy Control (the
 * tracker itself honours only Do Not Track) and for anything but a page view or an event, and
 * blanks the page title: the address already names the page.
 */
export function marketingBeforeSend(
  type: string,
  payload: UmamiPayload,
  nav: PrivacySignals | undefined = typeof navigator === "undefined" ? undefined : navigator,
): UmamiPayload | null {
  if (type !== "event" || hasGlobalPrivacyControl(nav)) {
    return null;
  }
  return { ...payload, title: "" };
}

/** True for a "Join the waitlist" link: the waitlist's address and the waitlist's words. */
function isWaitlistLink(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  const link = target.closest("a");
  return (
    link !== null &&
    link.getAttribute("href") === waitlistHref() &&
    link.textContent?.trim() === WAITLIST_LABEL
  );
}

/**
 * Counts a press of any "Join the waitlist" link, with the page it was on. One listener for the
 * whole document, so every waitlist link (they all use `waitlistHref` and `WAITLIST_LABEL`) is
 * covered without each knowing about counting. Returns the remover.
 */
export function watchWaitlistPresses(doc: Document = document): () => void {
  const onClick = (event: MouseEvent) => {
    if (isWaitlistLink(event.target)) {
      trackUmamiEvent("waitlist", { page: pageKey(doc.location?.pathname ?? "/") });
    }
  };
  doc.addEventListener("click", onClick, true);
  return () => doc.removeEventListener("click", onClick, true);
}

/** Installs the hook and the waitlist listener. Called once from the client entry. */
export function startVisitCounting(): void {
  installUmamiBeforeSend((type, payload) => marketingBeforeSend(type, payload));
  watchWaitlistPresses();
}

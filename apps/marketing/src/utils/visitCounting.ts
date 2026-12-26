import {
  hasGlobalPrivacyControl,
  installUmamiBeforeSend,
  referrerOrigin,
  trackUmamiEvent,
  trackUmamiPageView,
} from "@repo/ui/analytics";
import type { PrivacySignals, UmamiPayload } from "@repo/ui/analytics";
import { HELP_LINK, isHelpPath } from "./helpLink";
import { plusSignUpHref, SIGN_UP_LABEL, signUpHref } from "./site";
import { canonicalPath } from "./toolSlugs";

/**
 * Counting visits on the marketing site with Flump's own Umami (cookies statement "Counting
 * visits"). The server adds the tracker's script tag only when it is configured
 * (`server/umami.ts`) with its own page views off; this module is the site's side: the hook every
 * payload passes through, the page view (one per page, since every page is a full load) and the one
 * custom event, `sign-up`. All do nothing when the tracker is not on the page.
 */

/** A counted page: its canonical path (`/pricing`), or `other` for anything that is not a page. */
export const pageKey = (pathname: string): string =>
  canonicalPath(isHelpPath(pathname) ? HELP_LINK.path : pathname) ?? "other";

/**
 * The `data-before-send` hook. Sends nothing when the browser sends Global Privacy Control (the
 * tracker itself honours only Do Not Track) and for anything but a page view or an event, blanks
 * the page title (the address already names the page) and keeps only the referring site's origin.
 */
export function marketingBeforeSend(
  type: string,
  payload: UmamiPayload,
  nav: PrivacySignals | undefined = typeof navigator === "undefined" ? undefined : navigator,
): UmamiPayload | null {
  if (type !== "event" || hasGlobalPrivacyControl(nav)) {
    return null;
  }
  return { ...payload, title: "", referrer: referrerOrigin(payload.referrer) };
}

/** True for a "Get started" link (the sign-up address and the button's words) or "Get Flump Plus". */
function isSignUpLink(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  const link = target.closest("a");
  const href = link?.getAttribute("href");
  return (
    href === plusSignUpHref() ||
    (href === signUpHref() && link?.textContent?.trim() === SIGN_UP_LABEL)
  );
}

/**
 * Counts a press of any sign-up link, with the page it was on. One listener for the whole
 * document, so each (they all use `signUpHref` and `SIGN_UP_LABEL`, or `plusSignUpHref`) is
 * covered without each knowing about counting. Returns the remover.
 */
export function watchSignUpPresses(doc: Document = document): () => void {
  const onClick = (event: MouseEvent) => {
    if (isSignUpLink(event.target)) {
      trackUmamiEvent("sign-up", { page: pageKey(doc.location?.pathname ?? "/") });
    }
  };
  doc.addEventListener("click", onClick, true);
  return () => doc.removeEventListener("click", onClick, true);
}

/**
 * Installs the hook, then asks for this page's one view, and adds the sign-up listener. Called
 * once from the client entry. The hook goes first: the tracker sends nothing by itself
 * (`data-auto-track="false"`), so a page whose bundle never runs sends nothing at all.
 */
export function startVisitCounting(win: Window = window): void {
  installUmamiBeforeSend((type, payload) => marketingBeforeSend(type, payload), win);
  trackUmamiPageView(`${win.location.origin}${win.location.pathname}`, undefined, win);
  watchSignUpPresses(win.document);
}

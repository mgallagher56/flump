import { isReducedMotion } from "@repo/ui";
import { useEffect, useLayoutEffect, useRef } from "react";
import { NavigationType, useLocation, useNavigationType } from "react-router";
import type { Location } from "react-router";

/** `id` of every page's `<main>` (the skip link target); focus moves here on a new page. */
const MAIN_ID = "main";

// useLayoutEffect warns during server rendering; the server never scrolls, so a no-op is right.
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Positions = Record<string, number>;

function hashTarget(hash: string): HTMLElement | null {
  if (!hash || hash === "#") {
    return null;
  }
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

/**
 * The key a position is saved under. `BrowserRouter` gives every entry made by a full page load or a
 * native `#` jump the same key, "default" (a typed URL, a link from email, the skip link), so those
 * are told apart by their URL; otherwise one page's offset would open another page. Exported for
 * the tests.
 */
export function positionKey(
  location: Pick<Location, "key" | "pathname" | "search" | "hash">,
): string {
  return location.key === "default"
    ? `default:${location.pathname}${location.search}${location.hash}`
    : location.key;
}

/**
 * Moves keyboard and screen-reader focus to a link's anchor, so the next Tab starts there. A
 * section is not focusable by itself, so it takes `tabindex="-1"` (no ring: `index.css`).
 * `preventScroll` leaves the scroll to the caller, which may be gliding there.
 */
function focusTarget(target: HTMLElement): void {
  if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) {
    target.setAttribute("tabindex", "-1");
  }
  target.focus({ preventScroll: true });
}

/**
 * What to do with the scroll position after the router shows `location`. Exported for the tests.
 * - A link to an anchor (or the skip link): scroll its target into view; its `scroll-margin-top`
 *   clears the header. This comes first, so a saved offset never overrides an anchor. A link to
 *   a section of the page already open (`inPage`) glides there when motion is allowed, so the
 *   reader sees the page move down rather than jump (owner feedback, 16 Dec 2026); with reduced
 *   motion (the system or the header's "Reduce motion") it goes at once. Following a link (not
 *   back or forward) also moves focus to the anchor.
 * - Back or forward to an entry we saw: return to where the reader left it.
 * - Any other new page: the top, with focus on `<main>` for keyboard and screen-reader users.
 */
export function applyScroll(
  location: Pick<Location, "key" | "pathname" | "search" | "hash">,
  navigationType: NavigationType,
  positions: Positions,
  inPage = false,
): void {
  const target = hashTarget(location.hash);
  if (target) {
    const followed = navigationType !== NavigationType.Pop;
    target.scrollIntoView(
      followed && inPage && !isReducedMotion()
        ? { block: "start", behavior: "smooth" }
        : { block: "start" },
    );
    if (followed) {
      focusTarget(target);
    }
    return;
  }
  if (navigationType === NavigationType.Pop) {
    const saved = positions[positionKey(location)];
    if (saved !== undefined) {
      window.scrollTo(0, saved);
      return;
    }
  }
  window.scrollTo(0, 0);
  if (navigationType !== NavigationType.Pop) {
    document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
  }
}

/**
 * Scroll restoration for the marketing site's `BrowserRouter`, which (unlike a data router) has no
 * `<ScrollRestoration>`: without this a new page kept the old page's scroll position, so it opened
 * part way down. Renders nothing. The positions are held in memory. A page load (a reload, or
 * Back from another site) is left to the browser's own restoration, so history is manual only
 * while this document is on screen.
 */
export function ScrollManager(): null {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef<Positions>({});
  const currentKey = useRef(positionKey(location));
  const currentPage = useRef(`${location.pathname}${location.search}`);
  const firstRender = useRef(true);

  useEffect(() => {
    const manual = () => {
      window.history.scrollRestoration = "manual";
    };
    const auto = () => {
      window.history.scrollRestoration = "auto";
    };
    manual();
    window.addEventListener("pageshow", manual);
    window.addEventListener("pagehide", auto);
    return () => {
      window.removeEventListener("pageshow", manual);
      window.removeEventListener("pagehide", auto);
      auto();
    };
  }, []);

  // Keep the position of the entry on screen up to date. Saved as the reader scrolls (once a
  // frame), because by the time the next page has rendered the old position is gone.
  useEffect(() => {
    let frame = 0;
    const save = () => {
      positions.current[currentKey.current] = window.scrollY;
    };
    const onScroll = () => {
      if (frame) {
        return;
      }
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        save();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const { key, pathname, search, hash } = location;
  // The path, query, hash and navigation type only ever change together with the key, or with a
  // native `#` jump that keeps the key "default".
  useClientLayoutEffect(() => {
    const current = { key, pathname, search, hash };
    currentKey.current = positionKey(current);
    // Only the hash moved: a link to a section of the page already open.
    const inPage = currentPage.current === `${pathname}${search}`;
    currentPage.current = `${pathname}${search}`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    applyScroll(current, navigationType, positions.current, inPage);
  }, [key, pathname, search, hash, navigationType]);

  return null;
}

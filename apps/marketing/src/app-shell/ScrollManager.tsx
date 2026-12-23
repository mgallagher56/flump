import { STORAGE_KEYS } from "@flump/product";
import { isReducedMotion, optionalSessionStorage } from "@repo/ui";
import { useEffect, useLayoutEffect, useRef } from "react";
import { NavigationType, useLocation, useNavigationType } from "react-router";
import type { Location } from "react-router";

/** sessionStorage key for the scroll position of each history entry, so back works after a reload. */
export const SCROLL_STORAGE_KEY = STORAGE_KEYS.marketingScroll;

/** `id` of every page's `<main>` (the skip link target); focus moves here on a new page. */
const MAIN_ID = "main";

// useLayoutEffect warns during server rendering; the server never scrolls, so a no-op is right.
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Positions = Record<string, number>;

// Optional storage: nothing is read or written once the visitor switches it off on /cookies. Back
// and forward inside one visit still restore, from the positions held in memory.
const isPositions = (value: unknown): value is Positions =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((position) => typeof position === "number");

function readPositions(): Positions {
  try {
    const stored = optionalSessionStorage()?.getItem(SCROLL_STORAGE_KEY);
    if (!stored) {
      return {};
    }
    const parsed: unknown = JSON.parse(stored);
    return isPositions(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writePositions(positions: Positions): void {
  try {
    optionalSessionStorage()?.setItem(SCROLL_STORAGE_KEY, JSON.stringify(positions));
  } catch {
    // Storage can be full or blocked (private mode); back then starts at the top instead.
  }
}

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

/** The first load is a reload or back/forward (restore), not a fresh visit (leave at the top). */
function isReturnVisit(): boolean {
  try {
    const [entry] = performance.getEntriesByType("navigation");
    const type = entry && "type" in entry ? entry.type : undefined;
    return type === "reload" || type === "back_forward";
  } catch {
    return false;
  }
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
 * part way down. Renders nothing. On the first load it restores only a reload or a back/forward
 * visit to an entry it saved; a fresh visit is left where the browser puts it (the top or the
 * anchor).
 */
export function ScrollManager(): null {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef<Positions>({});
  const currentKey = useRef(positionKey(location));
  const currentPage = useRef(`${location.pathname}${location.search}`);
  const firstRender = useRef(true);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  // Keep the position of the entry on screen up to date. Saved as the reader scrolls (once a
  // frame), because by the time the next page has rendered the old position is gone.
  useEffect(() => {
    let frame = 0;
    const save = () => {
      positions.current[currentKey.current] = window.scrollY;
      writePositions(positions.current);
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
    window.addEventListener("pagehide", save);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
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
      positions.current = readPositions();
      const saved = positions.current[currentKey.current];
      // History is manual from here on, so the browser no longer restores a reload itself.
      if (isReturnVisit() && !hash && saved !== undefined) {
        window.scrollTo(0, saved);
      }
      return;
    }
    applyScroll(current, navigationType, positions.current, inPage);
  }, [key, pathname, search, hash, navigationType]);

  return null;
}

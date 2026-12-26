import { useContext, useEffect, useLayoutEffect } from "react";
import { UNSAFE_DataRouterContext, UNSAFE_DataRouterStateContext, useLocation } from "react-router";
import { scrollRestorationKey } from "~/utils/scrollRestorationKey";

const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const places: Record<string, number> = {};

/**
 * React Router's `<ScrollRestoration>`, but with the places held in memory: that component writes
 * them to sessionStorage, which the cookies page would then have to offer a way to switch off. A
 * reload, or Back from another site, is left to the browser's own restoration, so history is
 * manual only while this document is on screen.
 */
export function useScrollPlaces(): void {
  const router = useContext(UNSAFE_DataRouterContext)?.router;
  const state = useContext(UNSAFE_DataRouterStateContext);
  const location = useLocation();
  const restore = state?.restoreScrollPosition;
  const preventReset = state?.preventScrollReset;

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

  useClientLayoutEffect(
    () => router?.enableScrollRestoration(places, () => window.scrollY, scrollRestorationKey),
    [router],
  );

  useClientLayoutEffect(() => {
    if (restore === false || restore === undefined) {
      return;
    }
    if (typeof restore === "number") {
      window.scrollTo(0, restore);
      return;
    }
    const target = anchorOf(location.hash);
    if (target) {
      target.scrollIntoView();
    } else if (!preventReset) {
      window.scrollTo(0, 0);
    }
  }, [location, restore, preventReset]);
}

function anchorOf(hash: string): HTMLElement | null {
  try {
    return hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  } catch {
    return null;
  }
}

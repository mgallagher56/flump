import { useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * Keeps an element's drawn height in a CSS variable on the page, for the app shell to leave room
 * for it: enlarged text makes the example's bar and switch taller than the usual height.
 */
export function useShownHeight(
  variable: "--example-bar-height" | "--example-switch-height",
): RefObject<HTMLDivElement | null> {
  const shown = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = shown.current;
    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }
    const page = document.documentElement.style;
    const observer = new ResizeObserver(() =>
      page.setProperty(variable, `${element.offsetHeight}px`),
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      page.removeProperty(variable);
    };
  }, [variable]);
  return shown;
}

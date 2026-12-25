import { useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

/** The styles that leave room for an element, given the element as it is drawn. */
export type ShellRoom = (element: HTMLElement) => Readonly<Record<string, string>>;

/** The bar makes the sticky header taller: what sticks under the header starts below both. */
export const roomForBar: ShellRoom = (bar) => ({
  "--app-header-offset": `${bar.closest("header")?.offsetHeight ?? bar.offsetHeight}px`,
});

/** The switch floats over the foot of the page, with a 12px gap, where the plus would be. */
export const roomForSwitch: ShellRoom = (track) => ({
  "--app-quick-actions-offset": "0px",
  "padding-bottom": `${track.offsetHeight + 12}px`,
});

/**
 * Has the app shell leave room for an element of the example's, however tall enlarged text makes
 * it. Written on the shell from here, so the shell's own styles, which every page loads, hold
 * nothing for an example.
 */
export function useShellRoom<Shown extends HTMLElement>(room: ShellRoom): RefObject<Shown | null> {
  const shown = useRef<Shown>(null);
  useLayoutEffect(() => {
    const element = shown.current;
    const shell = element?.closest<HTMLElement>("[data-app-shell]");
    if (!element || !shell || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      for (const [name, value] of Object.entries(room(element))) {
        shell.style.setProperty(name, value);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      for (const name of Object.keys(room(element))) {
        shell.style.removeProperty(name);
      }
    };
  }, [room]);
  return shown;
}

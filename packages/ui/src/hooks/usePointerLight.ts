import { useCallback, useEffect, useState } from "react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const FINE_POINTER = "(hover: hover) and (pointer: fine)";
const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n * 100) / 100));

export interface UsePointerLightOptions {
  /** Set false to disable pointer tracking (for example in read-only sample mode). */
  readonly enabled?: boolean;
}

/**
 * Tracks a fine hovering pointer across Home's section cards and monthly check-in card (A14, G14).
 * Writes only `--light-x` and `--light-y` via one passive `pointermove` listener and at most one
 * `requestAnimationFrame` update per frame, plus `data-pointer-lit="true"` while hovered. Attaches
 * nothing on touch/coarse pointers or under either reduced-motion state.
 */
export function usePointerLight<T extends HTMLElement>(
  options: UsePointerLightOptions = {},
): (element: T | null) => void {
  const { enabled = true } = options;
  const reduced = usePrefersReducedMotion();
  const [element, setElement] = useState<T | null>(null);
  const ref = useCallback((node: T | null) => setElement(node), []);

  useEffect(() => {
    if (!element || !enabled || reduced || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(FINE_POINTER);
    let frame = 0;
    let latest: PointerEvent | null = null;
    let listening = false;

    const clear = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      latest = null;
      delete element.dataset.pointerLit;
      element.style.removeProperty("--light-x");
      element.style.removeProperty("--light-y");
    };

    const paint = () => {
      frame = 0;
      if (!latest) return;
      const b = element.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return;
      element.style.setProperty(
        "--light-x",
        `${clamp(((latest.clientX - b.left) / b.width) * 100)}%`,
      );
      element.style.setProperty(
        "--light-y",
        `${clamp(((latest.clientY - b.top) / b.height) * 100)}%`,
      );
      element.dataset.pointerLit = "true";
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      latest = event;
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const sync = () => {
      if (mql.matches && !listening) {
        element.addEventListener("pointermove", onMove, { passive: true });
        element.addEventListener("pointerleave", clear, { passive: true });
        listening = true;
      } else if (!mql.matches && listening) {
        element.removeEventListener("pointermove", onMove);
        element.removeEventListener("pointerleave", clear);
        listening = false;
        clear();
      }
    };

    sync();
    mql.addEventListener("change", sync);
    return () => {
      mql.removeEventListener("change", sync);
      if (listening) {
        element.removeEventListener("pointermove", onMove);
        element.removeEventListener("pointerleave", clear);
      }
      clear();
    };
  }, [element, enabled, reduced]);

  return ref;
}

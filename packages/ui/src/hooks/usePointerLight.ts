import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

export interface UsePointerLightOptions {
  /** Set false to disable pointer tracking (for example in read-only sample mode). */
  readonly enabled?: boolean;
}

const pct = (value: number, size: number) =>
  `${Math.min(100, Math.max(0, Math.round((value / size) * 100)))}%`;

/**
 * Tracks a fine hovering pointer across Home's section cards and monthly check-in card (A14, G14).
 * Writes only `--light-x` and `--light-y` via one passive `pointermove` listener and at most one
 * `requestAnimationFrame` update per frame, plus `data-pointer-lit="true"` once per hover.
 * Attaches nothing on touch/coarse pointers or under either reduced-motion state.
 */
export function usePointerLight<T extends HTMLElement>({
  enabled = true,
}: UsePointerLightOptions = {}): (element: T | null) => void {
  const reduced = usePrefersReducedMotion();
  const [el, setEl] = useState<T | null>(null);

  useEffect(() => {
    if (!el || !enabled || reduced || typeof window.matchMedia !== "function") {
      return;
    }
    const mql = window.matchMedia("(hover: hover) and (pointer: fine)");
    let on = false;
    let raf = 0;
    let ev: PointerEvent | null = null;
    const set = (x: string, y: string) => {
      el.style.setProperty("--light-x", x);
      el.style.setProperty("--light-y", y);
    };
    const clear = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      ev = null;
      delete el.dataset.pointerLit;
      set("", "");
    };
    const paint = () => {
      raf = 0;
      if (!ev) {
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        return;
      }
      set(pct(ev.clientX - r.left, r.width), pct(ev.clientY - r.top, r.height));
      if (!el.dataset.pointerLit) {
        el.dataset.pointerLit = "true";
      }
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "touch") {
        ev = e;
        if (!raf) {
          raf = requestAnimationFrame(paint);
        }
      }
    };
    const detach = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", clear);
      clear();
    };
    const sync = () => {
      if (mql.matches === on) {
        return;
      }
      on = mql.matches;
      if (on) {
        el.addEventListener("pointermove", move, { passive: true });
        el.addEventListener("pointerleave", clear, { passive: true });
      } else {
        detach();
      }
    };
    sync();
    mql.addEventListener("change", sync);
    return () => {
      mql.removeEventListener("change", sync);
      if (on) {
        detach();
      }
    };
  }, [el, enabled, reduced]);

  return setEl;
}

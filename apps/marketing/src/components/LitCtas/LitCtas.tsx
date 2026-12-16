import { Button, usePrefersReducedMotion } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useEffect, useRef } from "react";
import type { FC, MouseEvent } from "react";
import { moveToSection } from "../../motion/moveToSection";
import { litButton, row } from "./LitCtas.styles";

/** Where the light sits and how far the button leans, for a pointer over a button's box. */
export interface PointerLight {
  /** The light's centre, in px from the button's top-left. */
  readonly lx: number;
  readonly ly: number;
  /** The lean towards the pointer, in px: at most 2 across and 1.5 down each way. */
  readonly tx: number;
  readonly ty: number;
}

const round = (n: number) => Math.round(n * 100) / 100 + 0;

const share = (n: number, of: number) => (of > 0 ? n / of - 0.5 : 0);

/**
 * Prototype 11's pointer light for a button (its round three kit, from 1b): the light follows the
 * pointer, and the button leans towards it by up to 2px across and 1.5px down.
 */
export function pointerLightAt(
  clientX: number,
  clientY: number,
  box: { left: number; top: number; width: number; height: number },
): PointerLight {
  const x = clientX - box.left;
  const y = clientY - box.top;
  return {
    lx: round(x),
    ly: round(y),
    tx: round(share(x, box.width) * 4),
    ty: round(share(y, box.height) * 3),
  };
}

export interface LitCtasProps {
  /**
   * Where the button goes: the preview, one section of it, or a band on the same page (`#start`,
   * the home page's "Start in minutes").
   */
  href?: string;
  /** The button's words: "Interactive preview" unless it goes somewhere else. */
  label?: string;
  className?: string;
}

/** Whether a press is a plain left click, which the page handles: modified clicks keep the browser's. */
const plainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * The hero's call to action with prototype 11's pointer light (`p11/hero/LitCtas.tsx`): under a
 * mouse a soft light follows the pointer inside the button and the button leans a little towards
 * it, easing back on leave; a press presses it in. Touch, pen and reduced motion get the plain
 * button: no listeners and nothing written. One primary button, "Interactive preview" by default:
 * invite links are shared by hand, so nothing asks for an invite (owner and coordinator, 28 Nov
 * 2026).
 *
 * A link to a band on the same page (`#start`) moves there as the section control does
 * (`moveToSection`): smooth unless motion is reduced, held while the page settles, with focus on
 * the band's heading. Without JavaScript it is the browser's own jump to the band.
 */
export const LitCtas: FC<LitCtasProps> = ({
  href = "/preview",
  label = "Interactive preview",
  className,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const root = ref.current;
    if (!root || reduced) {
      return;
    }
    let frame = 0;
    let latest: PointerEvent | null = null;
    const paint = () => {
      frame = 0;
      const event = latest;
      const target = event?.target;
      const light = target instanceof Element ? target.closest<HTMLElement>("[data-light]") : null;
      if (!event || !light) {
        return;
      }
      const r = light.getBoundingClientRect();
      const at = pointerLightAt(event.clientX, event.clientY, r);
      light.style.setProperty("--lx", `${at.lx}px`);
      light.style.setProperty("--ly", `${at.ly}px`);
      light.style.setProperty("--tx", `${at.tx}px`);
      light.style.setProperty("--ty", `${at.ty}px`);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") {
        return;
      }
      latest = event;
      if (!frame) {
        frame = requestAnimationFrame(paint);
      }
    };
    const settle = (node: HTMLElement) => {
      node.style.setProperty("--tx", "0px");
      node.style.setProperty("--ty", "0px");
    };
    const out = (event: PointerEvent) => {
      const from =
        event.target instanceof Element ? event.target.closest<HTMLElement>("[data-light]") : null;
      const to =
        event.relatedTarget instanceof Element ? event.relatedTarget.closest("[data-light]") : null;
      if (from && from !== to) {
        settle(from);
      }
    };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerout", out);
    return () => {
      if (frame) {
        cancelAnimationFrame(frame);
      }
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerout", out);
      for (const node of Array.from(root.querySelectorAll<HTMLElement>("[data-light]"))) {
        for (const name of ["--lx", "--ly", "--tx", "--ty"]) {
          node.style.removeProperty(name);
        }
      }
    };
  }, [reduced]);

  /** Ends the hold of the last in-page move, if one is still held. */
  const finishRef = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => finishRef.current?.(), []);

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const band = href.startsWith("#") ? document.getElementById(href.slice(1)) : null;
    if (!band || !plainClick(event)) {
      return;
    }
    event.preventDefault();
    finishRef.current?.();
    finishRef.current = moveToSection(band, {
      reduced,
      onRelease: () => {
        finishRef.current = undefined;
      },
    });
  };

  return (
    <div className={cx(row, className)} data-lit-ctas="" ref={ref}>
      <Button asChild size="lg" variant="primary">
        <a className={litButton} data-light="" href={href} onClick={onClick}>
          {label}
        </a>
      </Button>
    </div>
  );
};

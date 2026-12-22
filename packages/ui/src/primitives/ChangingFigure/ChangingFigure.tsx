import { durations, easings } from "@flump/tokens/native";
import { useRef } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { isReducedMotion } from "../../hooks/usePrefersReducedMotion";
import { changingFigure } from "./ChangingFigure.styles";

const TIMING: KeyframeAnimationOptions = {
  duration: durations.fast,
  easing: `cubic-bezier(${easings.standard.join(", ")})`,
  fill: "both",
};

/**
 * How long a figure must have stood still before its next change fades. A slider changes it many
 * times a second, and a fade on each would leave it half drawn for the whole drag.
 */
const SETTLED_MS = durations.slow;

export interface ChangingFigureProps {
  /** The figure, already formatted. */
  children: ReactNode;
  className?: string;
}

/**
 * An estimate that answers an input: the old figure fades out as the new one fades in, over `fast`
 * (STYLE-GUIDE 11.1). It never counts from one to the other, so no figure shows that is not a
 * result (UX-GUIDELINES M3), and while a slider is dragged it follows each step at once: only
 * the first can start a fade, and the next step ends it. With reduced
 * motion the figure swaps at once.
 */
export const ChangingFigure: FC<ChangingFigureProps> = ({ children, className }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef<{ text: string; at: number } | null>(null);

  const fades = useRef<ReadonlyArray<Animation>>([]);

  // The figure is a node, so what it says is read from the page. A layout effect, so the new figure
  // is never seen whole before it fades in.
  useIsomorphicLayoutEffect(() => {
    const node = ref.current;
    // The drawn figure: a negative one also carries its spoken words, hidden from sight.
    const text = (node?.querySelector('[aria-hidden="true"]') ?? node)?.textContent ?? "";
    const before = last.current;
    if (!node || before?.text === text) {
      return;
    }
    const at = performance.now();
    last.current = { text, at };
    for (const fade of fades.current) {
      fade.cancel();
    }
    fades.current = [];
    if (
      !before?.text ||
      at - before.at < SETTLED_MS ||
      typeof node.animate !== "function" ||
      isReducedMotion()
    ) {
      node.removeAttribute("data-was");
      return;
    }
    node.dataset.was = before.text;
    const leaving = node.animate([{ opacity: 1 }, { opacity: 0 }], {
      ...TIMING,
      pseudoElement: "::after",
    });
    leaving.addEventListener("finish", () => node.removeAttribute("data-was"));
    fades.current = [
      leaving,
      ...[...node.children].map((child) =>
        child.animate([{ opacity: 0 }, { opacity: 1 }], { ...TIMING, fill: "none" }),
      ),
    ];
  }, [children]);

  return (
    <span className={cx(changingFigure(), className)} ref={ref}>
      <span>{children}</span>
    </span>
  );
};

export default ChangingFigure;

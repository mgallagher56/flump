import { usePrefersReducedMotion } from "@repo/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { headerHeight, moveToSection } from "../../motion/moveToSection";
import {
  button,
  count,
  dock,
  label,
  labelCell,
  labelSizer,
  nameText,
  nav,
} from "./HomeStopControl.styles";

/** The attribute that marks a stop, the short name it shows and its optional line. */
const STOP_ATTR = "data-home-section";
const NAME_ATTR = "data-home-section-name";
const LINE_ATTR = "data-home-section-line";

/** How long the control stays out of the way after the last scroll event. */
export const STOP_CONTROL_RETURN_MS = 700;

/** A stop is current once its top passes the header plus this share of the screen. */
const DEFAULT_LINE = 1 / 3;

/**
 * The index of the current stop: the last one whose top has passed a line under the header, a
 * third of the screen by default or the stop's own `data-home-section-line` (a fraction).
 */
export function currentStopIndex(
  tops: ReadonlyArray<{ top: number; line: number }>,
  header: number,
  viewport: number,
): number {
  let index = 0;
  tops.forEach(({ top, line }, i) => {
    if (top <= header + viewport * line) {
      index = i;
    }
  });
  return index;
}

const lineOf = (stop: HTMLElement) => {
  const raw = Number(stop.getAttribute(LINE_ATTR));
  return stop.hasAttribute(LINE_ATTR) && Number.isFinite(raw) ? raw : DEFAULT_LINE;
};

const nameOf = (stops: ReadonlyArray<HTMLElement>, index: number) =>
  stops[index]?.getAttribute(NAME_ATTR) ?? `Section ${index + 1}`;

export interface HomeStopControlProps {
  /** Shown beside the control, such as the page's motion control (MK14). */
  aside?: ReactNode;
}

/**
 * Previous and next section buttons with a live "3 of 14 Accounts" label (prototype 11's section
 * nav). Fixed at the bottom left. The stops are every element marked `data-home-section`, in
 * document order, each labelled by its heading (`aria-labelledby`) and named by
 * `data-home-section-name`.
 *
 * Moving tells the stop to finish arriving (`STOP_ARRIVE_EVENT`), scrolls it to just under the
 * header (smooth unless motion is reduced, then held there while the page settles: `holdMove`) and
 * moves focus to its heading, so a keyboard or screen reader user lands where a sighted one does.
 * While the page scrolls the control steps out of the way and returns 700ms after the last scroll,
 * never while it holds focus or the pointer is on it. Nothing is rendered until mounted: the count depends on the scroll
 * position, so the server HTML and a page without JavaScript have no control.
 */
export const HomeStopControl: FC<HomeStopControlProps> = ({ aside }) => {
  const reduced = usePrefersReducedMotion();
  const [stops, setStops] = useState<Array<HTMLElement>>([]);
  const [current, setCurrent] = useState(0);
  /** Ends the hold of the last move (`holdMove`). */
  const finishRef = useRef<(() => void) | undefined>(undefined);
  /**
   * The stop a held move is going to: the count keeps showing it while the page settles, since the
   * scroll the page makes then is not the reader's (it can reset to the top for a moment).
   */
  const heldRef = useRef<number | null>(null);
  useEffect(() => () => finishRef.current?.(), []);
  const [scrolling, setScrolling] = useState(false);

  useEffect(() => {
    const found = Array.from(document.querySelectorAll<HTMLElement>(`[${STOP_ATTR}]`));
    setStops(found);
    let timer = 0;
    const update = () => {
      if (heldRef.current !== null) {
        setCurrent(heldRef.current);
        return;
      }
      const tops = found.map((stop) => ({
        top: stop.getBoundingClientRect().top,
        line: lineOf(stop),
      }));
      setCurrent(currentStopIndex(tops, headerHeight(), window.innerHeight));
    };
    const onScroll = () => {
      update();
      setScrolling(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setScrolling(false), STOP_CONTROL_RETURN_MS);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
    };
  }, []);

  const go = useCallback(
    (index: number) => {
      const stop = stops[index];
      if (!stop) {
        return;
      }
      // Only the latest move is held, so a later move or the reader is never pulled back.
      finishRef.current?.();
      heldRef.current = reduced ? null : index;
      finishRef.current = moveToSection(stop, {
        reduced,
        onRelease: () => {
          heldRef.current = null;
          finishRef.current = undefined;
        },
      });
      setCurrent(index);
    },
    [stops, reduced],
  );

  if (stops.length < 2) {
    return null;
  }
  const atStart = current === 0;
  const atEnd = current === stops.length - 1;

  return (
    <div
      className={dock}
      data-first-screen={atStart || undefined}
      data-scrolling={scrolling || undefined}
      data-stop-control=""
    >
      <nav aria-label="Sections" className={nav}>
        <button
          aria-label={
            atStart ? "Previous section" : `Previous section: ${nameOf(stops, current - 1)}`
          }
          className={button({ next: false })}
          data-moves-page=""
          disabled={atStart}
          onClick={() => go(current - 1)}
          type="button"
        >
          <ChevronUp aria-hidden="true" size={20} />
        </button>
        {/*
          Every stop's label is laid out in the same grid cell, hidden but for the current one, so
          the label is always as wide as the widest and the arrows never move (owner, 4 Dec 2026).
          The others are drawn from attributes, so their words are never in the page's text.
        */}
        <p className={label}>
          <span className={labelCell} data-testid="stop-control-label">
            <span className={count}>
              {current + 1} of {stops.length}
            </span>{" "}
            <span className={nameText}>{nameOf(stops, current)}</span>
          </span>
          {stops.map((stop, index) => (
            <span
              aria-hidden="true"
              className={labelSizer}
              data-count={`${index + 1} of ${stops.length}`}
              data-name={nameOf(stops, index)}
              data-stop-sizer=""
              key={stop.id || index}
            />
          ))}
        </p>
        <button
          aria-label={atEnd ? "Next section" : `Next section: ${nameOf(stops, current + 1)}`}
          className={button({ next: true })}
          data-moves-page=""
          disabled={atEnd}
          onClick={() => go(current + 1)}
          type="button"
        >
          <ChevronDown aria-hidden="true" size={20} />
        </button>
      </nav>
      {aside}
    </div>
  );
};

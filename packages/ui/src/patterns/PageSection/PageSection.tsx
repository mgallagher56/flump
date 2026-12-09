import { useEffect, useId, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { useRememberedOpen } from "../../hooks/useRememberedOpen";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import type { SectionHeaderProps } from "../SectionHeader/SectionHeader";
import { pageSection } from "./PageSection.styles";

export interface PageSectionProps extends Pick<
  SectionHeaderProps,
  "title" | "description" | "icon" | "domain" | "tone" | "as" | "titleAddon" | "action"
> {
  /** The section's content: a card, a list, a `ResultBlock`. */
  children?: ReactNode;
  /**
   * Id for the heading, when something needs to move focus to it (the heading is always
   * focusable from script). Generated when not given.
   */
  headingId?: string;
  /** Id for the section element (also data-testid). The header takes `{id}-header`. */
  id?: string;
  /**
   * A supplementary section the reader can close to its header (collapsible sections spec, 9 Dec
   * 2026). The title becomes the disclosure button. Never for a page's main feature, its empty
   * state, an alert, or a guidance line a ruling keeps on every view.
   */
  collapsible?: boolean;
  /** Start state of a collapsible section, read once on mount. Default false: closed. */
  defaultOpen?: boolean;
  /**
   * Controlled open state, for a page that opens the section itself: an in-app link to it (a
   * router navigation changes the hash without a `hashchange` event) or a "Model this" hand-over.
   * Either own the state fully with `onOpenChange`, or pass `true` only to force it open and
   * `undefined` otherwise, so the remembered state shows. With `persistKey`, presses are still
   * remembered.
   */
  open?: boolean;
  /** Called with the next state on a press of the title, and with true when a link opens it. */
  onOpenChange?: (open: boolean) => void;
  /**
   * The line shown under the title while closed, in place of `description`: the figure or count
   * inside ("4 months", "3 pots"). Saved values only.
   */
  summary?: ReactNode;
  /**
   * Remembers the reader's open or closed choice on this device under this name (optional
   * storage, `flump.section-open`). Unique per section across the app: "budget.money-lasts".
   * A fixed name written in the code. Never built from an id, an account name or anything the
   * person typed: the cookies page promises section names only. Read with `defaultOpen` on
   * mount: give a section with a different key its own React `key` so it mounts afresh.
   */
  persistKey?: string;
  className?: string;
}

/**
 * One saved section of a page (E17 5A, STYLE-GUIDE 12.5): a `<section>` named by its
 * `SectionHeader`, holding the section's content. Use it for every block under the hero and the
 * KPI strip so sections read as separate. The modelling zone is not one of these: `ScenarioZone`
 * is its own section with its own heading and dashed outline.
 */
/**
 * Sections already opened by the history entry they arrived on, so a remount later on the same
 * entry (a view switch) does not reopen a section the reader has since closed. Keyed by the
 * router's entry key where there is one; without one every mount checks the hash.
 */
const openedOnArrival = new Set<string>();

const historyEntryKey = (): string | undefined => {
  const state: unknown = window.history.state;
  if (state !== null && typeof state === "object" && "key" in state) {
    return typeof state.key === "string" ? state.key : undefined;
  }
  return undefined;
};

export const PageSection: FC<PageSectionProps> = ({
  children,
  id = "page-section",
  headingId: headingIdProp,
  collapsible = false,
  defaultOpen = false,
  open,
  onOpenChange,
  summary,
  persistKey,
  className,
  ...header
}) => {
  const generatedId = useId();
  const contentId = useId();
  const headingId = headingIdProp ?? generatedId;
  const [rememberedOpen, setRememberedOpen] = useRememberedOpen(persistKey, defaultOpen);
  // Set by a press, so the fade plays when the reader opens a section, not on first paint.
  const [pressed, setPressed] = useState(false);
  const isOpen = !collapsible || (open ?? rememberedOpen);
  const slots = pageSection({ collapsible });
  // Read when the hash matches, so the effect runs per section rather than per render.
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  // A link to the section (`#breathing-room`) opens it without remembering it. Focus moves to its
  // heading on a hash change, and on arrival only while nothing else has focus, so a remount
  // later (a view switch) never takes focus from the reader.
  useEffect(() => {
    if (!collapsible || typeof window === "undefined") {
      return;
    }
    const openFromHash = (moveFocus: boolean) => {
      if (window.location.hash !== `#${id}`) {
        return;
      }
      setRememberedOpen(true, false);
      onOpenChangeRef.current?.(true);
      if (moveFocus) {
        window.requestAnimationFrame(() => document.getElementById(headingId)?.focus());
      }
    };
    const entry = historyEntryKey();
    const arrival = entry === undefined ? undefined : `${entry}#${id}`;
    if (arrival === undefined || !openedOnArrival.has(arrival)) {
      if (arrival !== undefined && window.location.hash === `#${id}`) {
        openedOnArrival.add(arrival);
      }
      const active = document.activeElement;
      openFromHash(active === null || active === document.body);
    }
    const onHashChange = () => openFromHash(true);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [collapsible, id, headingId, setRememberedOpen]);

  const toggle = () => {
    const next = !isOpen;
    setPressed(true);
    setRememberedOpen(next);
    onOpenChange?.(next);
  };

  return (
    <section
      aria-labelledby={headingId}
      className={cx(slots.root, className)}
      data-testid={id}
      id={id}
    >
      <SectionHeader
        {...header}
        disclosure={
          collapsible ? { open: isOpen, onToggle: toggle, controls: contentId, summary } : undefined
        }
        headingId={headingId}
        id={`${id}-header`}
      />
      {/* Closed content is kept (what was typed survives) and hidden on screen only: printing
          shows every section. Not the hidden attribute, which the reset hides even in print. */}
      <div
        className={slots.content}
        data-animate={collapsible && pressed ? "" : undefined}
        data-state={collapsible ? (isOpen ? "open" : "closed") : undefined}
        id={contentId}
      >
        {children}
      </div>
    </section>
  );
};

export default PageSection;

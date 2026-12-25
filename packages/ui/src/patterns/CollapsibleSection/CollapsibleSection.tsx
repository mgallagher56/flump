import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { useRememberedOpen } from "../../hooks/useRememberedOpen";
import { DisclosurePanel } from "../../primitives/DisclosurePanel/DisclosurePanel";
import { Heading } from "../../primitives/Heading/Heading";
import { Icon } from "../../primitives/Icon/Icon";
import { IconTile } from "../../primitives/IconTile/IconTile";
import type { SectionHeaderProps } from "../SectionHeader/SectionHeader";
import { sectionHeader } from "../SectionHeader/SectionHeader.styles";
import { collapsibleSection } from "./CollapsibleSection.styles";

export interface CollapsibleSectionProps extends Pick<
  SectionHeaderProps,
  "title" | "description" | "domain" | "tone" | "as" | "titleAddon" | "action" | "ruled"
> {
  /** The tile's icon. Without one there is no tile, for a short section inside a list of them. */
  icon?: SectionHeaderProps["icon"];
  /** The section's content: a card, a list, a `ResultBlock`, a what-if. */
  children?: ReactNode;
  /** Id for the heading, so something can move focus to it. Generated when not given. */
  headingId?: string;
  /** Id for the section element (also data-testid). A link to `#{id}` opens the section. */
  id?: string;
  /** Start state, read once on mount. Default false: closed. */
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

/**
 * A supplementary section the reader can close to its header (collapsible sections spec, 9 Dec
 * 2026): `PageSection`'s look, with the title as the disclosure button inside the heading. Never
 * for a page's main feature, its empty state, an alert, or a guidance line a ruling keeps on every
 * view. Its own component, so pages with no collapsible section load none of this.
 */
export const CollapsibleSection: FC<CollapsibleSectionProps> = ({
  children,
  id = "collapsible-section",
  headingId: headingIdProp,
  defaultOpen = false,
  open,
  onOpenChange,
  summary,
  persistKey,
  className,
  title,
  description,
  icon,
  domain,
  tone,
  as = "h2",
  titleAddon,
  action,
  ruled = true,
}) => {
  const generatedId = useId();
  const contentId = useId();
  const headingId = headingIdProp ?? generatedId;
  const [rememberedOpen, setRememberedOpen] = useRememberedOpen(persistKey, defaultOpen);
  // Set by a press, so it moves when the reader opens or closes it, not on first paint.
  const [pressed, setPressed] = useState(false);
  const isOpen = open ?? rememberedOpen;
  const slots = collapsibleSection();
  const headerSlots = sectionHeader({ ruled });
  const headerId = `${id}-header`;
  const summaryId = `${headerId}-summary`;
  const closedSummary = isOpen ? undefined : summary;
  const lastSpace = title.lastIndexOf(" ");
  const titleHead = title.slice(0, lastSpace + 1);
  const titleTail = title.slice(lastSpace + 1);
  // Read when the hash matches, so the effect runs per section rather than per render.
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  // A link to the section (`#breathing-room`) opens it without remembering it. Focus moves to its
  // heading on a hash change, and on arrival only while nothing else has focus, so a remount
  // later never takes focus from the reader.
  useEffect(() => {
    if (typeof window === "undefined") {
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
  }, [id, headingId, setRememberedOpen]);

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
      {/* SectionHeader's look, drawn here so the disclosure code loads only with this
          component: pages that use PageSection alone stay as light as before. */}
      <div className={headerSlots.root} data-testid={headerId} id={headerId}>
        {icon ? <IconTile domain={domain} icon={icon} tone={tone} /> : null}
        <div className={headerSlots.text}>
          <div className={headerSlots.titleRow}>
            <Heading as={as} id={headingId} size="md" tabIndex={-1}>
              {/* The name is the title alone, in both states (WAI disclosure); the summary
                  below is its description while closed. */}
              <button
                aria-controls={contentId}
                aria-describedby={closedSummary ? summaryId : undefined}
                aria-expanded={isOpen}
                className={slots.toggle}
                data-testid={`${headerId}-toggle`}
                id={`${headerId}-toggle`}
                type="button"
                onClick={toggle}
              >
                {titleHead}
                {/* The last word and the chevron never break apart, so the chevron stays on
                    the title's last line at 200% text. */}
                <span className={slots.lastWord}>
                  {titleTail}
                  <span aria-hidden="true" className={slots.chevron}>
                    <Icon icon={ChevronDown} size="sm" />
                  </span>
                </span>
              </button>
            </Heading>
            {titleAddon}
          </div>
          {closedSummary ? (
            <p
              className={cx(headerSlots.description, slots.summary)}
              data-testid={summaryId}
              id={summaryId}
            >
              {closedSummary}
            </p>
          ) : description ? (
            <p className={headerSlots.description}>{description}</p>
          ) : null}
        </div>
        {action ? <div className={headerSlots.action}>{action}</div> : null}
      </div>
      {/* Closed content is kept (what was typed survives) and hidden on screen only: printing
          shows every section. */}
      <DisclosurePanel
        keepMounted
        printClosed
        animate={pressed}
        className={slots.content}
        data-testid={`${id}-content`}
        gap="5"
        id={contentId}
        open={isOpen}
      >
        {children}
      </DisclosurePanel>
    </section>
  );
};

export default CollapsibleSection;

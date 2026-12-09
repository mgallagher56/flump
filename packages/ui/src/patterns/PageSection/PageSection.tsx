import { useEffect, useId } from "react";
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
  /** Start state of a collapsible section. Default false: closed. */
  defaultOpen?: boolean;
  /**
   * The line shown under the title while closed, in place of `description`: the figure or count
   * inside ("4 months", "3 pots"). Saved values only.
   */
  summary?: ReactNode;
  /**
   * Remembers the reader's open or closed choice on this device under this name (optional
   * storage, `flump.section-open`). Unique per section across the app: "budget.money-lasts".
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
export const PageSection: FC<PageSectionProps> = ({
  children,
  id = "page-section",
  headingId: headingIdProp,
  collapsible = false,
  defaultOpen = false,
  summary,
  persistKey,
  className,
  ...header
}) => {
  const generatedId = useId();
  const contentId = useId();
  const headingId = headingIdProp ?? generatedId;
  const slots = pageSection({ collapsible });
  const [rememberedOpen, setOpen] = useRememberedOpen(persistKey, defaultOpen);
  const isOpen = !collapsible || rememberedOpen;

  // A link to the section (`#breathing-room`) opens it, on arrival and on a later hash change, and
  // moves focus to its heading. The open state from a link is not remembered.
  useEffect(() => {
    if (!collapsible || typeof window === "undefined") {
      return;
    }
    const openFromHash = () => {
      if (window.location.hash === `#${id}`) {
        setOpen(true, false);
        window.requestAnimationFrame(() => document.getElementById(headingId)?.focus());
      }
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
    // setOpen changes only with the key; the hash check reads the live location.
  }, [collapsible, id, headingId, setOpen]);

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
          collapsible
            ? { open: isOpen, onToggle: () => setOpen(!isOpen), controls: contentId, summary }
            : undefined
        }
        headingId={headingId}
        id={`${id}-header`}
      />
      {/* Hidden, not unmounted, while closed: what was typed inside survives closing it. */}
      <div className={slots.content} hidden={!isOpen} id={contentId}>
        {children}
      </div>
    </section>
  );
};

export default PageSection;

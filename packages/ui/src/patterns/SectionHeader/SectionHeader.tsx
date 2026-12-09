import type { IconComponent } from "@flump/icons/web";
import { ChevronDown } from "lucide-react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { Heading } from "../../primitives/Heading/Heading";
import type { HeadingElement } from "../../primitives/Heading/Heading";
import { Icon } from "../../primitives/Icon";
import { IconTile } from "../../primitives/IconTile";
import type { IconTileDomain, IconTileTone } from "../../primitives/IconTile";
import { sectionHeader } from "./SectionHeader.styles";

export interface SectionHeaderProps {
  /** Sentence case, names the section: "Where your money goes". */
  title: string;
  /** One line saying what the section is. Never a figure (figures belong in the section). */
  description?: ReactNode;
  /** A Lucide icon for the tile. The tile is decorative: the title names the section. */
  icon: IconComponent;
  /** Tile colour from the area map. Ignored when `tone` is given. */
  domain?: IconTileDomain;
  /** Explicit tile colour. `accent` is the E17 Damson, for sections outside the areas. */
  tone?: IconTileTone;
  /** Heading level. Defaults to `h2`: sections sit directly under the page title. */
  as?: Exclude<HeadingElement, "h1">;
  /** Id for the heading, so the section can point `aria-labelledby` at it. */
  headingId?: string;
  /** Sits beside the title: a badge or an info tip. */
  titleAddon?: ReactNode;
  /** At most one quiet action at the end of the row (an outline "Edit" button, a link). */
  action?: ReactNode;
  /**
   * Makes the title a disclosure button (the WAI disclosure pattern inside the heading): pressing
   * it opens or closes the section's content. Set by `PageSection` when it is collapsible.
   */
  disclosure?: SectionDisclosure;
  /** Id for the root element (also data-testid). */
  id?: string;
  className?: string;
}

export interface SectionDisclosure {
  open: boolean;
  onToggle: () => void;
  /** Id of the content the button opens and closes. */
  controls: string;
  /**
   * One line shown under the title while closed, in place of the description: the figure or count
   * the section holds ("4 months", "3 pots"), so closing never hides what matters. It is the
   * button's description, never part of its name or the heading's.
   */
  summary?: ReactNode;
}

/**
 * Opens every section on a page (E17 5A, STYLE-GUIDE 12.5): an icon tile, a title and one line
 * saying what the section is. With the 36px section gap in `PageBody` it makes each section read as
 * its own block.
 */
export const SectionHeader: FC<SectionHeaderProps> = ({
  title,
  description,
  icon,
  domain,
  tone,
  as = "h2",
  headingId,
  titleAddon,
  action,
  disclosure,
  id = "section-header",
  className,
}) => {
  const slots = sectionHeader();
  const closed = disclosure !== undefined && !disclosure.open;
  const summary = closed ? disclosure.summary : undefined;
  const summaryId = `${id}-summary`;
  const lastSpace = title.lastIndexOf(" ");
  const titleHead = title.slice(0, lastSpace + 1);
  const titleTail = title.slice(lastSpace + 1);
  return (
    <div className={cx(slots.root, className)} data-testid={id} id={id}>
      <IconTile domain={domain} icon={icon} tone={tone} />
      <div className={slots.text}>
        <div className={slots.titleRow}>
          {/* Focusable from script only, so "Update your details" can land on the section. */}
          <Heading as={as} id={headingId} size="md" tabIndex={-1}>
            {disclosure ? (
              // The name is the title alone, in both states (WAI disclosure); the summary below
              // is its description while closed.
              <button
                aria-controls={disclosure.controls}
                aria-describedby={summary ? summaryId : undefined}
                aria-expanded={disclosure.open}
                className={slots.toggle}
                data-testid={`${id}-toggle`}
                id={`${id}-toggle`}
                type="button"
                onClick={disclosure.onToggle}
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
            ) : (
              title
            )}
          </Heading>
          {titleAddon}
        </div>
        {summary ? (
          <p className={slots.description} data-testid={summaryId} id={summaryId}>
            {summary}
          </p>
        ) : description ? (
          <p className={slots.description}>{description}</p>
        ) : null}
      </div>
      {action ? <div className={slots.action}>{action}</div> : null}
    </div>
  );
};

export default SectionHeader;

import type { IconComponent } from "@flump/icons/web";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { Heading } from "../../primitives/Heading/Heading";
import type { HeadingElement } from "../../primitives/Heading/Heading";
import { IconTile } from "../../primitives/IconTile/IconTile";
import type { IconTileDomain, IconTileTone } from "../../primitives/IconTile/IconTile";
import { PageActions } from "../PageActions/PageActions";
import type { PageAction } from "../PageActions/PageActions";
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
   * The page's main action when it acts on this section (button placement option B). Drawn from
   * md, before `action`; below md the page header or the quick actions button has it.
   */
  pageActions?: ReadonlyArray<PageAction>;
  /** False drops the rule under the header. Default true. */
  ruled?: boolean;
  /** Id for the root element (also data-testid). */
  id?: string;
  className?: string;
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
  pageActions,
  ruled = true,
  id = "section-header",
  className,
}) => {
  const hasPageActions = pageActions !== undefined && pageActions.length > 0;
  // With only page actions (drawn from md), the slot is not drawn below md either.
  const slots = sectionHeader({ ruled, wideOnly: hasPageActions && !action });
  return (
    <div className={cx(slots.root, className)} data-testid={id} id={id}>
      <IconTile domain={domain} icon={icon} tone={tone} />
      {/* The text and the actions wrap in their own row, so a narrow screen or large text drops
          the actions under the text while the tile stays beside the title. */}
      <div className={slots.body}>
        <div className={slots.text}>
          <div className={slots.titleRow}>
            {/* Focusable from script only, so "Update your details" can land on the section. */}
            <Heading as={as} id={headingId} size="md" tabIndex={-1}>
              {title}
            </Heading>
            {titleAddon}
          </div>
          {description ? <p className={slots.description}>{description}</p> : null}
        </div>
        {action || hasPageActions ? (
          <div className={slots.action}>
            {pageActions && hasPageActions ? <PageActions actions={pageActions} /> : null}
            {action}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default SectionHeader;

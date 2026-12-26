import { Info } from "@flump/icons/web";
import { PRODUCT } from "@flump/product";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { Icon } from "../../primitives/Icon/Icon";
import {
  projectionNotice,
  projectionNoticeIcon,
  projectionNoticeChevron,
  projectionNoticeText,
  projectionNoticeToggle,
} from "./ProjectionNotice.styles";

/**
 * The full wording: the same text as the canonical `PROJECTION_NOTICE` in `@flump/finance-engine`
 * (the tests hold the two equal). Kept here, not imported, so the marketing pages that show a
 * notice do not load a separate disclaimers chunk (their first-load weight budget, 19 December
 * 2026). It frames every projection as guidance, not advice. The owner and a solicitor own the
 * final text, so this is a placeholder and not a claim of legal review.
 */
export const PROJECTION_NOTICE_TEXT = `Guidance, not advice. ${PRODUCT.name} works from the figures you enter and shows estimates, which can differ from what happens in practice. It is not financial, tax, investment or debt advice.`;

/** The always-visible short line, as the canonical `PROJECTION_NOTICE_SHORT` (tests hold them equal). */
export const PROJECTION_NOTICE_SHORT_TEXT = "Guidance, not advice.";

/** The label of the button that shows the rest of the wording. Same on the phone. */
export const PROJECTION_NOTICE_MORE_LABEL = "About these estimates";

/** The wording after the short line: derived from the canonical text, never retyped. */
export const PROJECTION_NOTICE_REST = PROJECTION_NOTICE_TEXT.slice(
  PROJECTION_NOTICE_SHORT_TEXT.length + 1,
);

export interface ProjectionNoticeProps {
  /** Replaces the default wording where a page needs a more specific sentence. Shown in full. */
  children?: ReactNode;
  /**
   * A sentence shown first, inside the same note, before the short line. It is always shown in
   * full. Use it to fold a page's own caveat (for example "Unverified estimate. ...") into the
   * one notice instead of adding a second one (E16 P4.1, P4.3).
   */
  lead?: ReactNode;
  /**
   * False when the `lead` opens its own info tip: the notice then draws no icon of its own, so a
   * line never carries two (design review, 22 Dec 2026).
   */
  icon?: boolean;
  /**
   * Only the `lead`, for a region under the page's one notice: the short line is not said twice.
   * Draws nothing without a `lead`.
   */
  leadOnly?: boolean;
  className?: string;
}

/**
 * The page's one "Guidance, not advice" notice (E16 P4). Quiet `note` style: secondary text on the
 * surrounding surface with a top hairline. Place it at the foot of the first region that shows a
 * projection (the `ScenarioZone` footer when the page has one), once per page.
 *
 * Without `children`, the `lead` (if any) and the short line "Guidance, not advice." are always
 * visible, and the rest of the wording is one tap away on "About these estimates", inline (owner
 * decision, 19 December 2026). The short line is never hidden or reworded. With `children`, the
 * override shows in full with no button.
 */
export const ProjectionNotice: FC<ProjectionNoticeProps> = ({
  children,
  lead,
  icon = true,
  leadOnly = false,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const restId = useId();
  if (leadOnly && !lead) {
    return null;
  }
  return (
    <div
      aria-label={leadOnly ? undefined : "Guidance, not advice"}
      className={cx(projectionNotice(), className)}
      data-notice={leadOnly ? "lead" : "projection"}
      data-testid={leadOnly ? "projection-notice-lead" : "projection-notice"}
      role="note"
    >
      {icon ? (
        <span className={projectionNoticeIcon()}>
          <Icon icon={Info} size="sm" stamp="small" />
        </span>
      ) : null}
      <div className={projectionNoticeText()}>
        {lead ? (
          <>
            <span data-notice-lead="">{lead}</span>{" "}
          </>
        ) : null}
        {leadOnly
          ? null
          : (children ?? (
              <>
                {PROJECTION_NOTICE_SHORT_TEXT}{" "}
                {/* A disclosure toggle with a turning chevron, not a link (owner, 20 December 2026:
                it read as a link to another page). */}
                <button
                  aria-controls={restId}
                  aria-expanded={open}
                  className={projectionNoticeToggle()}
                  data-testid="projection-notice-toggle"
                  onClick={() => setOpen((value) => !value)}
                  type="button"
                >
                  {PROJECTION_NOTICE_MORE_LABEL}
                  <span aria-hidden="true" className={projectionNoticeChevron()}>
                    <Icon icon={ChevronDown} size="sm" />
                  </span>
                </button>
                <span hidden={!open} id={restId}>
                  {open ? ` ${PROJECTION_NOTICE_REST}` : null}
                </span>
              </>
            ))}
      </div>
    </div>
  );
};

export default ProjectionNotice;

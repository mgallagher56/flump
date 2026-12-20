import type { FC, ReactNode } from "react";
import { StatusBadge } from "../../primitives/StatusBadge/StatusBadge";
import {
  previewCaption,
  previewContent,
  previewFrame,
  previewHeader,
  previewSwitchButton,
  previewSwitcher,
  previewTitle,
  previewTitleGroup,
} from "./PreviewFrame.styles";

export type SampleHouseholdKey = "renter" | "homeowner";

export interface PreviewFrameProps {
  /** Identifier for HTML ids and data-testid hooks. */
  id: string;
  /** Title displayed in the preview frame header. It also names the figure. */
  title: string;
  /**
   * Element for the title. Defaults to `h2`. Pass `p` when the surrounding section already has
   * its own visible heading, so one section never carries two headings at the same level.
   */
  titleAs?: "h2" | "h3" | "h4" | "p";
  /** Badge text, defaults to "Example". */
  badge?: string;
  /** Active sample household when a switcher is provided. */
  household?: SampleHouseholdKey;
  /** Callback when user changes household. Switcher is rendered when provided. */
  onHouseholdChange?: (household: SampleHouseholdKey) => void;
  /**
   * A caption under the frame, for what the figures leave out. None by default: the Example badge
   * already says the figures are a sample (owner feedback, 20 Dec 2026).
   */
  caption?: ReactNode;
  /** Content rendered inside the frame. */
  children: ReactNode;
  className?: string;
}

/**
 * Accessible frame wrapping live illustrative previews across marketing and sandbox surfaces.
 * Marks figures clearly as example data with the badge, with an optional household switcher and
 * figcaption.
 */
export const PreviewFrame: FC<PreviewFrameProps> = ({
  id,
  title,
  titleAs: TitleElement = "h2",
  badge = "Example",
  household = "renter",
  onHouseholdChange,
  caption,
  children,
  className,
}) => {
  const titleId = `${id}-title`;
  const badgeId = `${id}-badge`;
  const captionId = `${id}-caption`;

  return (
    <figure
      aria-labelledby={`${titleId} ${badgeId}`}
      className={`${previewFrame()} ${className ?? ""}`.trim()}
      data-testid={id}
      id={id}
    >
      <header className={previewHeader()}>
        <div className={previewTitleGroup()}>
          <TitleElement className={previewTitle()} id={titleId}>
            {title}
          </TitleElement>
          <StatusBadge id={badgeId} size="sm" variant="neutral">
            {badge}
          </StatusBadge>
        </div>

        {onHouseholdChange && (
          <fieldset
            aria-label="Choose sample household"
            className={previewSwitcher()}
            data-testid={`${id}-switcher`}
          >
            <button
              aria-pressed={household === "renter"}
              className={previewSwitchButton({ active: household === "renter" })}
              data-testid={`${id}-switch-renter`}
              id={`${id}-switch-renter`}
              onClick={() => onHouseholdChange("renter")}
              type="button"
            >
              Renting
            </button>
            <button
              aria-pressed={household === "homeowner"}
              className={previewSwitchButton({ active: household === "homeowner" })}
              data-testid={`${id}-switch-homeowner`}
              id={`${id}-switch-homeowner`}
              onClick={() => onHouseholdChange("homeowner")}
              type="button"
            >
              Paying a mortgage
            </button>
          </fieldset>
        )}
      </header>

      <div className={previewContent()} data-testid={`${id}-content`}>
        {children}
      </div>

      {caption ? (
        <figcaption className={previewCaption()} data-testid={captionId} id={captionId}>
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
};

export default PreviewFrame;

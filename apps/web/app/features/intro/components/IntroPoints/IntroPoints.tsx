import { IconTile, Icon } from "@repo/ui";
import { Check } from "lucide-react";
import type { FC, ReactNode } from "react";
import type { IntroTile } from "../../introVisuals";
import { introPointsRecipe } from "./IntroPoints.styles";

export interface IntroPointsProps {
  /**
   * The heading's element: the tour's page heading is the h1; a section intro's sits under its
   * dialog's title (h3). `p` is for a dialog whose hidden title already says the same words, so the
   * drawn copy is kept from assistive technology and read once.
   */
  as?: "h1" | "h2" | "h3" | "p";
  /** The chip above the heading: the area's or section's name with its stamp. */
  chip?: { readonly label: string; readonly tile: IntroTile } | null;
  /** Null when the dialog's drawn title already carries it (a page help with no chip). */
  heading: string | null;
  /** The heading's id, for a dialog or region it names. */
  headingId?: string;
  points: ReadonlyArray<string>;
  size?: "page" | "dialog";
  /** Anything above the chip, such as the tour's step counter. */
  before?: ReactNode;
}

/** The intro's words: an area chip, the heading and the ticked points (two or three). */
export const IntroPoints: FC<IntroPointsProps> = ({
  as: HeadingTag = "h2",
  chip,
  heading,
  headingId,
  points,
  size = "page",
  before,
}) => {
  const classes = introPointsRecipe({ size });
  return (
    <div className={classes.root}>
      {before}
      {chip ? (
        <span className={classes.chip} data-testid="intro-chip" id="intro-chip">
          <IconTile domain={chip.tile.domain} icon={chip.tile.icon} size={24} />
          {chip.label}
        </span>
      ) : null}
      {heading === null ? null : (
        <HeadingTag
          aria-hidden={HeadingTag === "p" ? true : undefined}
          className={classes.heading}
          id={headingId}
          tabIndex={HeadingTag === "h1" ? -1 : undefined}
        >
          {heading}
        </HeadingTag>
      )}
      <ul className={classes.list}>
        {points.map((point) => (
          <li className={classes.point} key={point}>
            <span className={classes.tick}>
              <Icon icon={Check} size="sm" />
            </span>
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

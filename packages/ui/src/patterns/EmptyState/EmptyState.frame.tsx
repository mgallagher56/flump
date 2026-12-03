import { createElement } from "react";
import type { FC, ReactNode } from "react";
import { OrbImage } from "../../primitives/OrbImage/OrbImage";
import type { EmptyStateProps } from "./EmptyState";
import { emptyStateRecipe } from "./EmptyState.styles";

export interface EmptyStateFrameProps extends Omit<
  EmptyStateProps,
  "illustration" | "scene" | "orbs"
> {
  /** The picture, already chosen; hidden from assistive technology. */
  artwork?: ReactNode;
  /** The quiet corner orbs, already decided. */
  showOrbs?: boolean;
}

/**
 * `EmptyState`'s markup, with the picture and orbs already decided. It never loads the document
 * pictures, so a component that never shows one (`KpiStrip`'s small prompt) keeps them off pages
 * that do not need them.
 */
export const EmptyStateFrame: FC<EmptyStateFrameProps> = ({
  title,
  description,
  icon,
  artwork,
  showOrbs = false,
  action,
  secondaryAction,
  headingLevel = "h2",
  tone = "default",
  size = "md",
  id = "empty-state",
}) => {
  const classes = emptyStateRecipe({ tone, size });

  return (
    <section id={id} data-testid={id} className={classes.root} aria-labelledby={`${id}-title`}>
      {showOrbs ? (
        <>
          <OrbImage className={classes.orbTopRight} emphasis="quiet" size={132} tone="sky" />
          <OrbImage className={classes.orbBottomLeft} emphasis="quiet" size={64} tone="violet" />
        </>
      ) : null}
      {artwork ? (
        <div
          id={`${id}-illustration`}
          data-testid={`${id}-illustration`}
          className={classes.illustration}
          aria-hidden="true"
        >
          {artwork}
        </div>
      ) : null}
      {icon ? (
        <div
          id={`${id}-icon`}
          data-testid={`${id}-icon`}
          className={classes.icon}
          aria-hidden="true"
        >
          {icon}
        </div>
      ) : null}
      {createElement(
        headingLevel,
        { id: `${id}-title`, "data-testid": `${id}-title`, className: classes.title },
        title,
      )}
      {description ? (
        <p
          id={`${id}-description`}
          data-testid={`${id}-description`}
          className={classes.description}
        >
          {description}
        </p>
      ) : null}
      {action || secondaryAction ? (
        <div id={`${id}-action`} data-testid={`${id}-action`} className={classes.action}>
          {action}
          {secondaryAction ? (
            <div
              id={`${id}-secondary-action`}
              data-testid={`${id}-secondary-action`}
              className={classes.secondaryAction}
            >
              {secondaryAction}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};

import { createElement } from "react";
import type { FC, ReactNode } from "react";
import { useSceneSettle } from "../../hooks/useSceneSettle";
import { Illustration } from "../../primitives/Illustration/Illustration";
import type { DocumentScene } from "../../primitives/Illustration/Illustration";
import { OrbImage } from "../../primitives/OrbImage/OrbImage";
import { useOrbArea } from "../OrbGroup/OrbGroup";
import type { OrbArea } from "../OrbGroup/OrbGroup";
import { emptyStateRecipe } from "./EmptyState.styles";

const EMPTY_SCENE_BY_AREA: Record<OrbArea, DocumentScene> = {
  home: "empty-goals",
  accounts: "empty-accounts",
  budget: "onboarding",
  pay: "empty-accounts",
  debt: "empty-debt",
  mortgage: "empty-accounts",
  savings: "empty-savings",
  pension: "empty-pension",
  settings: "empty-accounts",
  onboarding: "empty-accounts",
  other: "empty-accounts",
};

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  /** Decorative artwork, always hidden from assistive technology. */
  illustration?: ReactNode;
  /** Explicit document scene when outside `OrbAreaProvider`. */
  scene?: DocumentScene;
  /** Show quiet corner orbs on desktop beside the picture (defaults to true when an area or scene is active and no icon is shown). */
  orbs?: boolean;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  /** `h1` only where the empty state replaces the whole page, so it is the page heading. */
  headingLevel?: "h1" | "h2" | "h3";
  /**
   * `default` is a sunken panel. `muted` drops the tinted fill for places where the empty
   * state should recede. `card` sits on the card surface with a hairline border, for an empty state
   * that is the whole page (an opt-in screen), so it reads as content rather than a hole.
   */
  tone?: "default" | "muted" | "card";
  size?: "md" | "sm";
  id?: string;
}

export const EmptyState: FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  illustration,
  scene,
  orbs,
  action,
  secondaryAction,
  headingLevel = "h2",
  tone = "default",
  size = "md",
  id = "empty-state",
}) => {
  const classes = emptyStateRecipe({ tone, size });
  const area = useOrbArea();
  const autoScene =
    !illustration && !icon ? (scene ?? (area ? EMPTY_SCENE_BY_AREA[area] : undefined)) : undefined;
  const shouldSettle = useSceneSettle(
    autoScene ? `empty:${autoScene}` : "none",
    Boolean(autoScene),
  );
  const artwork =
    illustration ??
    (autoScene ? (
      <Illustration scene={autoScene} settle={shouldSettle} size="md" variant="document" />
    ) : null);
  const showOrbs = Boolean(artwork) && !icon && (orbs ?? (Boolean(area) || Boolean(scene)));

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

export default EmptyState;

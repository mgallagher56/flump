import type { FC, ReactNode } from "react";
import { useSceneSettle } from "../../hooks/useSceneSettle";
import { DocumentIllustration } from "../../primitives/Illustration/Illustration.documentIllustration";
import type { DocumentScene } from "../../primitives/Illustration/Illustration.documents";
import { useOrbArea } from "../OrbGroup/OrbGroup";
import type { OrbArea } from "../OrbGroup/OrbGroup";
import { EmptyStateFrame } from "./EmptyState.frame";

const EMPTY_SCENE_BY_AREA: Partial<Record<OrbArea, DocumentScene>> = {
  home: "empty-goals",
  accounts: "empty-accounts",
  budget: "feature-budget",
  debt: "empty-debt",
  savings: "empty-savings",
  pension: "empty-pension",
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
  const area = useOrbArea();
  const autoScene =
    !illustration && !icon
      ? (scene ?? (size !== "sm" && area ? EMPTY_SCENE_BY_AREA[area] : undefined))
      : undefined;
  const shouldSettle = useSceneSettle(
    autoScene ? `empty:${area ?? autoScene}` : "none",
    Boolean(autoScene),
  );
  const artwork =
    illustration ??
    (autoScene ? (
      <DocumentIllustration scene={autoScene} settle={shouldSettle} size={size} />
    ) : null);
  const showOrbs =
    size !== "sm" && Boolean(artwork) && !icon && (orbs ?? (Boolean(area) || Boolean(scene)));

  return (
    <EmptyStateFrame
      action={action}
      artwork={artwork}
      description={description}
      headingLevel={headingLevel}
      icon={icon}
      id={id}
      secondaryAction={secondaryAction}
      showOrbs={showOrbs}
      size={size}
      title={title}
      tone={tone}
    />
  );
};

export default EmptyState;

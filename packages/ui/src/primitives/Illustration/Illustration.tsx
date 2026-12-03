import type { FC } from "react";
import { useSceneSettle } from "../../hooks/useSceneSettle";
import { DocumentIllustration } from "../DocumentIllustration/DocumentIllustration";
import type { DocumentIllustrationOwnProps } from "../DocumentIllustration/DocumentIllustration";
import { SceneShapeList, sceneDefinitions } from "./Illustration.scenes";
import type { IllustrationScene } from "./Illustration.scenes";
import { illustrationRecipe } from "./Illustration.scenes.styles";

export type { DocumentPalette, DocumentScene } from "./Illustration.documents";
export type { IllustrationScene } from "./Illustration.scenes";

interface CommonProps {
  /**
   * The largest width the picture may take (it fills its container up to this). Flat scenes: sm
   * 140px, md 200px, lg 260px, xl 320px. Document pictures: see `DocumentIllustrationOwnProps`.
   */
  size?: "sm" | "md" | "lg" | "xl";
  id?: string;
}

export interface FlatIllustrationProps extends CommonProps {
  /** The flat scenes (STYLE-GUIDE 8.1), the default style. */
  variant?: "flat";
  /** Which scene to draw. One scene per view. */
  scene: IllustrationScene;
  /**
   * E17 Demo 7: Settle animation on first view.
   * If omitted, uses `useSceneSettle(scene)` to run once per visit under motion-safe.
   */
  settle?: boolean;
}

export interface DocumentIllustrationProps extends DocumentIllustrationOwnProps {
  /** Document cards (STYLE-GUIDE 8.3): tilted cards and paper with sample content. Still by default (opt-in settle on empty states and check-in summary). */
  variant: "document";
}

export type IllustrationProps = FlatIllustrationProps | DocumentIllustrationProps;

const FlatIllustration: FC<FlatIllustrationProps> = ({ scene, size = "md", id, settle }) => {
  // A caller that sets `settle` decides it; the hook then leaves the scene unclaimed for a real empty state.
  const autoSettle = useSceneSettle(scene, settle === undefined);
  const shouldSettle = settle ?? autoSettle;

  return (
    <svg
      id={id}
      data-testid={id}
      data-scene={scene}
      data-scene-settle={shouldSettle ? "" : undefined}
      aria-hidden="true"
      className={illustrationRecipe({ size })}
      focusable="false"
      role="presentation"
      viewBox="0 0 240 180"
    >
      <SceneShapeList shapes={sceneDefinitions[scene]} />
    </svg>
  );
};

/**
 * Soft decorative artwork for empty states, onboarding and error pages, in one of two styles:
 * flat scenes (the default) or document cards (`variant="document"`). Always hidden from
 * assistive technology; the words beside it carry the meaning. Never place it inside KPIs, charts
 * or tables, and never use it to show an outcome.
 */
export const Illustration: FC<IllustrationProps> = (props) =>
  props.variant === "document" ? (
    <DocumentIllustration {...props} />
  ) : (
    <FlatIllustration {...props} />
  );

export default Illustration;

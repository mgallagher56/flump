import type { FC } from "react";
import { DOCUMENT_GRID_WIDTH, documentDefinitions } from "../Illustration/Illustration.documents";
import type { DocumentPalette, DocumentScene } from "../Illustration/Illustration.documents";
import { DocumentShapeList } from "../Illustration/Illustration.documentShapes";
import { documentRecipe } from "./DocumentIllustration.styles";

/** `DocumentIllustration`'s props: `Illustration`'s document props without `variant`. */
export interface DocumentIllustrationOwnProps {
  /**
   * The largest width the picture may take (it fills its container up to this). Document pictures
   * are never narrower than 280px, so their text stays at 12px or more: sm 280px, md 320px, lg
   * 360px, xl 400px. Give a document picture at least 280px of room, or it scrolls sideways on a
   * 320px screen.
   */
  size?: "sm" | "md" | "lg" | "xl";
  id?: string;
  /** Document cards (STYLE-GUIDE 8.3): tilted cards and paper with sample content. Still by default (opt-in settle on empty states and check-in summary). */
  scene: DocumentScene;
  /**
   * `"app"` (default): the look every app and page uses (STYLE-GUIDE 8.3). `"orb"`: the marketing
   * home page's opt-in look, prototype 11's orb colours on the pension mark and rule, the ticket's
   * top band, the check-in tab's edge, the calendar band, the question bubble and the not-found
   * tabs. Marketing home page only (UX-GUIDELINES MK5).
   */
  palette?: DocumentPalette;
  /**
   * Settle animation on first view (EmptyState and check-in summary). Defaults to false so
   * marketing and error pictures stay still.
   */
  settle?: boolean;
}

/**
 * `Illustration variant="document"` on its own, without the flat scenes, so a page that shows
 * only document pictures never loads them. Same picture, same markup.
 */
export const DocumentIllustration: FC<DocumentIllustrationOwnProps> = ({
  scene,
  size = "md",
  id,
  palette = "app",
  settle = false,
}) => {
  const picture = documentDefinitions[scene];
  return (
    <svg
      id={id}
      data-testid={id}
      data-scene={scene}
      data-scene-settle={settle ? "" : undefined}
      data-variant="document"
      data-palette={palette === "orb" ? "orb" : undefined}
      aria-hidden="true"
      className={documentRecipe({ size })}
      focusable="false"
      role="presentation"
      viewBox={`0 0 ${DOCUMENT_GRID_WIDTH} ${picture.height}`}
    >
      <DocumentShapeList palette={palette} shapes={picture.pieces} />
    </svg>
  );
};

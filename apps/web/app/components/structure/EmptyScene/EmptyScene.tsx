import { useSceneSettle } from "@repo/ui";
import type { DocumentScene, OrbArea } from "@repo/ui";
import { DocumentIllustration } from "@repo/ui/primitives/DocumentIllustration/DocumentIllustration";
import type { FC } from "react";

export interface EmptySceneProps {
  area: OrbArea;
  scene: DocumentScene;
}

/** An empty page's picture, settling once a visit. `LateEmptyState` loads this file when it shows. */
export const EmptyScene: FC<EmptySceneProps> = ({ area, scene }) => (
  <DocumentIllustration scene={scene} settle={useSceneSettle(`empty:${area}`)} />
);

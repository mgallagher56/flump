import { useOrbArea } from "@repo/ui";
import { EmptyStateFrame } from "@repo/ui/patterns/EmptyState/EmptyState.frame";
import type { EmptyStateFrameProps } from "@repo/ui/patterns/EmptyState/EmptyState.frame";
import { lazy, Suspense } from "react";
import type { FC } from "react";
import type { EmptySceneProps } from "../EmptyScene/EmptyScene";
import { emptyPicture } from "./LateEmptyState.styles";

/** It is decoration, so where its file cannot be fetched its space stays empty. */
const Scene = lazy<FC<EmptySceneProps>>(() =>
  import("../EmptyScene/EmptyScene").then(
    (module) => ({ default: module.EmptyScene }),
    () => ({ default: () => null }),
  ),
);

export interface LateEmptyStateProps extends Omit<
  EmptyStateFrameProps,
  "artwork" | "showOrbs" | "icon" | "size"
> {
  scene: "feature-budget" | "empty-savings";
}

/**
 * `EmptyState` with its picture loaded only when it shows. The drawings are heavy and most visits
 * never see an empty page, so a page near its limit (`scripts/check-web-weight.ts`) uses this. As
 * there, the picture and the orbs belong to the app's areas, so a story shows neither.
 */
export const LateEmptyState: FC<LateEmptyStateProps> = ({ scene, ...frame }) => {
  const area = useOrbArea();
  return (
    <EmptyStateFrame
      {...frame}
      artwork={
        area ? (
          <div className={emptyPicture({ scene })}>
            <Suspense fallback={null}>
              <Scene area={area} scene={scene} />
            </Suspense>
          </div>
        ) : null
      }
      showOrbs={area !== undefined}
    />
  );
};

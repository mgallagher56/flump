import { useSceneSettle } from "@repo/ui";
import { DocumentIllustration } from "@repo/ui/primitives/DocumentIllustration/DocumentIllustration";
import type { FC } from "react";

/** The budget slip on an empty Year plan. The page loads this file only when it shows it. */
export const YearPlanEmptyPicture: FC = () => (
  <DocumentIllustration scene="feature-budget" settle={useSceneSettle("empty:budget")} />
);

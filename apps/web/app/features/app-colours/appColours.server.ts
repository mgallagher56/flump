import type { RolloutFeatures } from "~/utils/rollout";
import { appColoursOpen } from "./appColour";
import href from "@repo/ui/app-colours.css?url";

/**
 * The stylesheet with the colours people can pick, or null where they are not open to the person.
 * Named by the server alone, so no page's script or stylesheet carries it for anybody else.
 */
export const appColoursHref = (features: RolloutFeatures): string | null =>
  appColoursOpen(features) ? href : null;

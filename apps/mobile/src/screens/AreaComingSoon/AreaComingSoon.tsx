import { FEATURE_NAME } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { Button } from "../../components/Button/Button";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import {
  AREA_COMING_SOON_BODY,
  areaComingSoonHeading,
  GO_TO_MORE,
  UK_ONLY_PAGE,
} from "../../copy/navigation";
import { StatusMessage } from "../StatusMessage/StatusMessage";

export interface AreaComingSoonProps {
  /** The area not open yet; named as web names it (`FEATURE_NAME`, "Retirement plan"). */
  area: FeatureKey;
  /** The area works from UK rules and the person is in another country: it is not coming. */
  ukOnly?: boolean;
  onGo: () => void;
}

/**
 * A page the person chose whose area is not open to them yet (rollout flags; owner choice, 16
 * December 2026): it says the area is coming soon, in web's words, with one way back to More. No
 * figure and no read of the area: the backend refuses a closed area's routes.
 */
export function AreaComingSoon({ area, ukOnly = false, onGo }: AreaComingSoonProps) {
  return (
    <StatusMessage
      heading={ukOnly ? UK_ONLY_PAGE.heading : areaComingSoonHeading(FEATURE_NAME[area])}
      body={ukOnly ? UK_ONLY_PAGE.body : AREA_COMING_SOON_BODY}
      edges={["right", "bottom", "left"]}
      illustration={
        <DocumentPicture scene="not-found-app" size="sm" testID="area-coming-soon-picture" />
      }
      testID="area-coming-soon"
    >
      <Button label={GO_TO_MORE} testID="area-coming-soon-action" onPress={onGo} />
    </StatusMessage>
  );
}

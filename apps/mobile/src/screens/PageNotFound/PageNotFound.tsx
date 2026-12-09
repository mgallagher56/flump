import { Button } from "../../components/Button/Button";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import {
  CALCULATOR_NOT_FOUND_BODY,
  GO_TO_CALCULATORS,
  GO_TO_HOME,
  GO_TO_MORE,
  LINK_NOT_FOUND_BODY,
  PAGE_NOT_FOUND_BODY,
  PAGE_NOT_FOUND_HEADING,
} from "../../copy/navigation";
import { StatusMessage } from "../StatusMessage/StatusMessage";

const WAYS = {
  more: { body: PAGE_NOT_FOUND_BODY, label: GO_TO_MORE },
  home: { body: LINK_NOT_FOUND_BODY, label: GO_TO_HOME },
  calculators: { body: CALCULATOR_NOT_FOUND_BODY, label: GO_TO_CALCULATORS },
} as const;

/**
 * A `flump://` link the app does not know, with one way back: to More for an unknown
 * `flump://page/...` (its page belongs there), to Home for any other path. Above the words, the
 * app's own not-found picture (A12, `not-found-app`: its tabs read Home and Accounts), still, as on
 * web's error card.
 */
export function PageNotFound({ way, onGo }: { way: keyof typeof WAYS; onGo: () => void }) {
  return (
    <StatusMessage
      heading={PAGE_NOT_FOUND_HEADING}
      body={WAYS[way].body}
      edges={["right", "bottom", "left"]}
      illustration={
        <DocumentPicture scene="not-found-app" size="sm" testID="page-not-found-picture" />
      }
      testID="page-not-found"
    >
      <Button label={WAYS[way].label} testID="page-not-found-action" onPress={onGo} />
    </StatusMessage>
  );
}

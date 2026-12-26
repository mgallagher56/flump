import { Button } from "@repo/ui";
import { useId, useSyncExternalStore } from "react";
import type { FC } from "react";
import {
  readAdvertAnswer,
  saveAdvertAnswer,
  subscribeAdvertAnswer,
} from "../../utils/advertChoice";
import { advertChoice, advertChoiceStatus } from "./AdvertChoice.styles";

export const ADVERT_CHOICE_LABEL = "Don't remember which advert I came from";
export const ADVERT_KEPT = "A cookie in this browser remembers which advert you came from.";
export const ADVERT_REFUSED_STATUS =
  "This browser does not remember which advert you came from. We will not ask again for six months.";
export const ADVERT_NOTHING = "This browser remembers nothing about our adverts.";

/**
 * The cookies page's way to change the answer to `AdvertQuestion`: a toggle button, pressed while
 * the answer is no. Pressing it again forgets the answer, so the next advert asks once more.
 */
export const AdvertChoice: FC = () => {
  const answer = useSyncExternalStore(subscribeAdvertAnswer, readAdvertAnswer, () => null);
  const statusId = useId();
  const refused = answer === "no";
  return (
    <div className={advertChoice}>
      <Button
        aria-describedby={statusId}
        aria-pressed={refused}
        onClick={() => saveAdvertAnswer(refused ? null : "no")}
        size="md"
        type="button"
        variant="secondary"
      >
        {ADVERT_CHOICE_LABEL}
      </Button>
      <p aria-live="polite" className={advertChoiceStatus} id={statusId}>
        {refused ? ADVERT_REFUSED_STATUS : answer === null ? ADVERT_NOTHING : ADVERT_KEPT}
      </p>
    </div>
  );
};

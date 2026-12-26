import { SIGN_UP_ADVERT } from "@flump/copy/settings";
import { Button } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { statusText } from "~/features/settings/settings.styles";
import { SIGN_UP_ADVERT_INTENT } from "~/features/settings/signUpAdvert";
import type { SignUpAdvertActionData } from "~/features/settings/signUpAdvert";
import { advertHeading, advertSetting, advertText } from "./SignUpAdvertSetting.styles";

export interface SignUpAdvertSettingProps {
  /** The saved advert's name; null when none is saved, or when it could not be read. */
  advert: string | null;
}

/**
 * The advert that brought somebody here, saved with their account at sign-up, and the way to take
 * it off again (privacy notice, "The advert that brought you"). Shown only to somebody who has one,
 * and says that it has gone only after they removed it here.
 */
export const SignUpAdvertSetting: FC<SignUpAdvertSettingProps> = ({ advert }) => {
  const fetcher = useFetcher<SignUpAdvertActionData>();
  const removed = fetcher.data?.ok === true;
  const removedRef = useRef<HTMLParagraphElement>(null);
  // The button that had focus has gone.
  useEffect(() => {
    if (removed) {
      removedRef.current?.focus();
    }
  }, [removed]);
  if (advert === null && !removed) {
    return null;
  }
  return (
    <div className={advertSetting()} data-testid="sign-up-advert" id="sign-up-advert">
      <h3 className={advertHeading()}>{SIGN_UP_ADVERT.heading}</h3>
      {removed || advert === null ? (
        <p className={advertText()} ref={removedRef} tabIndex={-1}>
          {SIGN_UP_ADVERT.removed}
        </p>
      ) : (
        <>
          <p className={advertText()}>{SIGN_UP_ADVERT.saved(advert)}</p>
          <Button
            pending={fetcher.state !== "idle"}
            size="sm"
            type="button"
            variant="outline"
            onClick={() =>
              void fetcher.submit({ intent: SIGN_UP_ADVERT_INTENT }, { method: "post" })
            }
          >
            {SIGN_UP_ADVERT.remove}
          </Button>
          {fetcher.state === "idle" && fetcher.data?.ok === false ? (
            <p className={statusText({ tone: "danger" })} role="alert">
              {SIGN_UP_ADVERT.failed}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
};

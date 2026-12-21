import { Switch } from "@repo/ui";
import {
  browserAsksNotToTrack,
  isVisitCountingOff,
  setVisitCountingOff,
  subscribeVisitCounting,
} from "@repo/ui/analytics";
import { useSyncExternalStore } from "react";
import type { FC } from "react";
import { legalHref, useMarketingOrigin } from "~/utils/legalLinks";
import { visitCountLink, visitCountSetting, visitCountStatus } from "./VisitCountSetting.styles";

export const VISIT_COUNT_SWITCH_LABEL = "Count my visits anonymously";
const VISIT_COUNT_SWITCH_HINT =
  "Flump counts which pages are used, without cookies, and never sends your figures. This choice is for this browser only.";
export const VISIT_COUNT_SWITCH_ON = "On. Your visits in this browser are counted.";
export const VISIT_COUNT_SWITCH_OFF = "Off. Your visits in this browser are not counted.";
export const VISIT_COUNT_SWITCH_BROWSER =
  "Your browser asks sites not to track you, so your visits are not counted.";

/** The cookies page's section on counting visits. */
const COUNTING_VISITS_ANCHOR = "#counting-visits";

const noSubscribe = () => () => {};
const readBrowser = () =>
  browserAsksNotToTrack(typeof navigator === "undefined" ? undefined : navigator);

/**
 * The app's way to object to counting visits (privacy notice 0.11): on by default; off stores
 * Umami's own opt-out key in this browser, which the tracker reads before every send, so it works
 * at once. The marketing site has its own button, as storage is per site.
 */
export const VisitCountSetting: FC = () => {
  const off = useSyncExternalStore(subscribeVisitCounting, isVisitCountingOff, () => false);
  const browserSaysNo = useSyncExternalStore(noSubscribe, readBrowser, () => false);
  const marketingOrigin = useMarketingOrigin();
  const status = off
    ? VISIT_COUNT_SWITCH_OFF
    : browserSaysNo
      ? VISIT_COUNT_SWITCH_BROWSER
      : VISIT_COUNT_SWITCH_ON;
  return (
    <div className={visitCountSetting()} data-testid="visit-count-setting">
      <Switch
        checked={!off}
        hint={VISIT_COUNT_SWITCH_HINT}
        id="visit-count-setting"
        label={VISIT_COUNT_SWITCH_LABEL}
        onChange={(event) => setVisitCountingOff(!event.target.checked)}
      />
      <p aria-live="polite" className={visitCountStatus()}>
        {status}
      </p>
      <a
        className={visitCountLink()}
        href={`${legalHref("cookies", marketingOrigin)}${COUNTING_VISITS_ANCHOR}`}
      >
        How counting visits works
      </a>
    </div>
  );
};

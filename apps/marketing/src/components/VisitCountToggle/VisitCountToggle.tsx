import { Button } from "@repo/ui";
import {
  browserAsksNotToTrack,
  isVisitCountingOff,
  setVisitCountingOff,
  subscribeVisitCounting,
} from "@repo/ui/analytics";
import { cx } from "@repo/ui/styled-system/css";
import { useId, useSyncExternalStore } from "react";
import type { FC } from "react";
import { visitCountStatus, visitCountToggle } from "./VisitCountToggle.styles";

export const VISIT_COUNT_LABEL = "Don't count my visits";
export const VISIT_COUNT_ON = "Your visits to this site are counted, without cookies.";
export const VISIT_COUNT_OFF = "Your visits to this site are not counted in this browser.";
export const VISIT_COUNT_BROWSER =
  "Your browser asks sites not to track you, so your visits are not counted.";

const noSubscribe = () => () => {};
const readBrowser = () =>
  browserAsksNotToTrack(typeof navigator === "undefined" ? undefined : navigator);

export interface VisitCountToggleProps {
  className?: string;
}

/**
 * The cookies page's way to object to counting visits (PECR Schedule A1 paragraph 5): a real
 * toggle button, pressed while this browser's visits are not counted. It records the choice in
 * Umami's own opt-out key, which the tracker reads before every send, so it works at once and
 * works whether or not counting is switched on. The line below says what holds now.
 */
export const VisitCountToggle: FC<VisitCountToggleProps> = ({ className }) => {
  const off = useSyncExternalStore(subscribeVisitCounting, isVisitCountingOff, () => false);
  const browserSaysNo = useSyncExternalStore(noSubscribe, readBrowser, () => false);
  const statusId = useId();
  const status = off ? VISIT_COUNT_OFF : browserSaysNo ? VISIT_COUNT_BROWSER : VISIT_COUNT_ON;
  return (
    <div
      className={cx(visitCountToggle(), className)}
      data-testid="visit-count-toggle"
      id="visit-count-toggle"
    >
      <Button
        aria-describedby={statusId}
        aria-pressed={off}
        onClick={() => setVisitCountingOff(!off)}
        size="md"
        type="button"
        variant="secondary"
      >
        {VISIT_COUNT_LABEL}
      </Button>
      <p aria-live="polite" className={visitCountStatus()} id={statusId}>
        {status}
      </p>
    </div>
  );
};

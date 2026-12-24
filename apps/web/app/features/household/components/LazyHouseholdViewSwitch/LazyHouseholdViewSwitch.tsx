import { lazy, Suspense, useRef, useState } from "react";
import type { FC } from "react";
import type { HouseholdViewSwitchProps } from "../HouseholdViewSwitch/HouseholdViewSwitch";
import { HouseholdViewWait } from "../HouseholdViewWait/HouseholdViewWait";
import { switchPlace } from "./LazyHouseholdViewSwitch.styles";

interface SwitchOrRetryProps extends HouseholdViewSwitchProps {
  onRetry: () => void;
}

const NotHere: FC<SwitchOrRetryProps> = ({ onRetry }) => (
  <HouseholdViewWait failed onRetry={onRetry} />
);

/* `lazy` keeps a failure for good, so each try is a new one. */
const loadSwitch = () =>
  lazy<FC<SwitchOrRetryProps>>(() =>
    import("../HouseholdViewSwitch/HouseholdViewSwitch")
      .then((module) => ({ default: module.HouseholdViewSwitch }))
      .catch(() => ({ default: NotHere })),
  );

/**
 * `HouseholdViewSwitch` for a page with no room for it in its first load. Its place is held until
 * it comes, so nothing moves, and the page says so if it cannot.
 */
export const LazyHouseholdViewSwitch: FC<HouseholdViewSwitchProps> = (props) => {
  const [Switch, setSwitch] = useState(loadSwitch);
  const place = useRef<HTMLDivElement>(null);
  /** The pressed button goes, so the focus stays where the switch will be. */
  const retry = () => {
    place.current?.focus();
    setSwitch(loadSwitch());
  };
  return (
    <div ref={place} tabIndex={-1}>
      <Suspense
        fallback={
          <div
            className={switchPlace()}
            data-testid="household-switch-place"
            id="household-switch-place"
          />
        }
      >
        <Switch {...props} onRetry={retry} />
      </Suspense>
    </div>
  );
};

import { HOUSEHOLD_SWITCH } from "@flump/copy/householdSwitch";
import { Tabs, VisuallyHidden } from "@repo/ui";
import type { FC } from "react";
import type { HouseholdViewMode } from "../../household";
import { switchBar } from "./HouseholdViewSwitch.styles";

export interface HouseholdViewSwitchProps {
  value: HouseholdViewMode;
  onChange: (value: HouseholdViewMode) => void;
  /** The Household view's file is on its way: said to a screen reader. */
  opening?: boolean;
}

const VIEW_TABS = [
  { value: "me", label: HOUSEHOLD_SWITCH.me },
  { value: "household", label: HOUSEHOLD_SWITCH.household },
];

/**
 * The "Me / Household" switch (E34 C4), shown only to a household member when the household
 * feature is on. Uses the one `@repo/ui` Tabs component. There is no view of the other person
 * alone.
 */
export const HouseholdViewSwitch: FC<HouseholdViewSwitchProps> = ({
  value,
  onChange,
  opening = false,
}) => (
  <div className={switchBar()} data-testid="household-view-switch" id="household-view-switch">
    <Tabs
      aria-label={HOUSEHOLD_SWITCH.label}
      items={VIEW_TABS}
      size="sm"
      value={value}
      onValueChange={(next) => {
        if (next === "me" || next === "household") {
          onChange(next);
        }
      }}
    />
    <VisuallyHidden aria-live="polite">{opening ? HOUSEHOLD_SWITCH.opening : null}</VisuallyHidden>
  </div>
);

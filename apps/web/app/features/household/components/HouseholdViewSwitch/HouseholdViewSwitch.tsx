import { Tabs } from "@repo/ui";
import type { FC } from "react";
import type { HouseholdViewMode } from "../../household";
import { switchBar } from "./HouseholdViewSwitch.styles";

export interface HouseholdViewSwitchProps {
  value: HouseholdViewMode;
  onChange: (value: HouseholdViewMode) => void;
}

const VIEW_TABS = [
  { value: "me", label: "Me" },
  { value: "household", label: "Household" },
];

/**
 * The "Me / Household" switch (E34 C4), shown only to a household member when the household
 * feature is on. Uses the one `@repo/ui` Tabs component. There is no view of the other person
 * alone.
 */
export const HouseholdViewSwitch: FC<HouseholdViewSwitchProps> = ({ value, onChange }) => (
  <div className={switchBar()} data-testid="household-view-switch">
    <Tabs
      aria-label="Whose figures to show"
      items={VIEW_TABS}
      size="sm"
      value={value}
      onValueChange={(next) => {
        if (next === "me" || next === "household") {
          onChange(next);
        }
      }}
    />
  </div>
);

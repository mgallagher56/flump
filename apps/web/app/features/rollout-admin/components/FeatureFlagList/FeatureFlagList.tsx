import type { AdminFeatureDto, FeatureKey } from "@flump/api-contract";
import { useState } from "react";
import type { FC } from "react";
import { FeatureFlagCard } from "../FeatureFlagCard/FeatureFlagCard";
import { flagList } from "./FeatureFlagList.styles";

export interface FeatureFlagListProps {
  features: ReadonlyArray<AdminFeatureDto>;
  /** Today's UK date (YYYY-MM-DD), the latest date a step can be recorded on. */
  today: string;
}

/**
 * Every area on the rollout page, one line each. Opening one closes the one before, so the page
 * stays short; what was typed in a closed area is kept.
 */
export const FeatureFlagList: FC<FeatureFlagListProps> = ({ features, today }) => {
  const [openKey, setOpenKey] = useState<FeatureKey | null>(null);
  return (
    <div className={flagList()}>
      {features.map((feature) => (
        <FeatureFlagCard
          feature={feature}
          key={feature.key}
          open={openKey === feature.key}
          today={today}
          onOpenChange={(open) => setOpenKey(open ? feature.key : null)}
        />
      ))}
    </div>
  );
};

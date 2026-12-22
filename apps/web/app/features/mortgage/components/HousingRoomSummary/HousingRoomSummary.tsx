import { aMonth, DETAILS, housingFactValue } from "@flump/copy/mortgageEstimates";
import { currentHousingFact, isFigureKnown } from "@flump/finance-engine/mortgage-estimates";
import type {
  CurrentHousingLabel,
  Figure,
  HousingRoom,
} from "@flump/finance-engine/mortgage-estimates";
import { Button, Switch } from "@repo/ui";
import type { FC } from "react";
import {
  factLabel,
  factRow,
  factValue,
  missingActions,
  summaryCard,
  summaryHeader,
  summarySubtitle,
  summaryTitle,
  toggleList,
  toggleRow,
} from "./HousingRoomSummary.styles";

export interface HousingRoomSummaryProps {
  housingRoom: Figure<HousingRoom>;
  includeSavings: boolean;
  includeOtherSpending: boolean;
  onIncludeSavingsChange: (next: boolean) => void;
  onIncludeOtherSpendingChange: (next: boolean) => void;
  onNavigate?: (to: string) => void;
}

const HOUSING_LABELS: Record<CurrentHousingLabel, string> = {
  rent: DETAILS.rent,
  mortgage: DETAILS.mortgage,
  housing: DETAILS.housing,
};

/**
 * Displays the user's saved budget toggles (planned savings, other spending) and current
 * housing payment as plain facts beside "Left each month before housing" (E39 section 4b).
 */
export const HousingRoomSummary: FC<HousingRoomSummaryProps> = ({
  housingRoom,
  includeSavings,
  includeOtherSpending,
  onIncludeSavingsChange,
  onIncludeOtherSpendingChange,
  onNavigate,
}) => {
  if (!isFigureKnown(housingRoom)) {
    return (
      <section aria-labelledby="housing-room-heading" className={summaryCard()}>
        <div className={summaryHeader}>
          <h2 className={summaryTitle} id="housing-room-heading">
            {DETAILS.title}
          </h2>
          <p className={summarySubtitle}>{DETAILS.missingProfile}</p>
        </div>
        {onNavigate ? (
          <div className={missingActions}>
            <Button size="sm" variant="outline" onClick={() => onNavigate("/app/profile")}>
              {DETAILS.openProfile}
            </Button>
            <Button size="sm" variant="outline" onClick={() => onNavigate("/app/budget")}>
              {DETAILS.openBudget}
            </Button>
          </div>
        ) : null}
      </section>
    );
  }

  const room = housingRoom.value;
  const housingFact = currentHousingFact(room);

  return (
    <section aria-labelledby="housing-room-heading" className={summaryCard()}>
      <div className={summaryHeader}>
        <h2 className={summaryTitle} id="housing-room-heading">
          {DETAILS.title}
        </h2>
        <p className={summarySubtitle}>{DETAILS.subtitle}</p>
      </div>

      <div className={toggleList}>
        <Switch
          checked={includeSavings}
          className={toggleRow}
          hint={
            <span data-testid="planned-savings-amount" id="planned-savings-amount">
              {aMonth(room.plannedSavings)}
            </span>
          }
          label={DETAILS.savings}
          onChange={(e) => onIncludeSavingsChange(e.target.checked)}
        />
        <Switch
          checked={includeOtherSpending}
          className={toggleRow}
          hint={
            <span data-testid="other-spending-amount" id="other-spending-amount">
              {aMonth(room.otherSpending)}
            </span>
          }
          label={DETAILS.otherSpending}
          onChange={(e) => onIncludeOtherSpendingChange(e.target.checked)}
        />
      </div>

      {housingFact ? (
        <div className={factRow} data-testid="current-housing-fact" id="current-housing-fact">
          <span className={factLabel}>{HOUSING_LABELS[housingFact.label]}</span>
          <span className={factValue}>
            {housingFactValue(housingFact.monthly, housingFact.estimated, housingFact.shared)}
          </span>
        </div>
      ) : null}
    </section>
  );
};

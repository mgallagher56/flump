import { OWN_PENSION, ZONE } from "@flump/copy/pension";
import {
  ownContributionHelper,
  ownPensionZoneSummary,
  selectOwnContributionChange,
} from "@flump/finance-engine";
import type { OwnContribution, ProfileFacts } from "@flump/finance-engine";
import {
  DELTA_PANEL_COPY,
  ProjectionNotice,
  ScenarioZone,
  SimulatorSplitLayout,
  SliderField,
} from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import type { ScenarioState } from "~/hooks/useScenarioState";
import { PENSION_SCENARIO_ZONE_ID } from "../PensionContributionScenario/PensionContributionScenario";
import {
  noSalaryLink,
  noSalaryNote,
} from "../PensionContributionScenario/PensionContributionScenario.styles";
import { PensionTakeHomeEffect } from "../PensionTakeHomeEffect/PensionTakeHomeEffect";

/** What the person pays a month before the top-up, in memory only. */
type OwnContributionScenarioState = ScenarioState<{ monthly: number }>;

/** Pounds the slider moves by. A figure between two steps can be typed. */
const STEP = 10;

export interface OwnContributionScenarioProps {
  scenario: OwnContributionScenarioState;
  own: OwnContribution;
  /** The zone asks for the income when none is saved. */
  hasIncome: boolean;
  /** Saved profile facts for the take-home engine. Read only. */
  takeHomeFacts: ProfileFacts;
  /** The day the tax year is read from. */
  today: Date;
  /** The page shows another tax figure (the £100,000 line), so the notice needs the lead. */
  showsOtherTaxFigure?: boolean;
  /** The page shows its one projection notice above the zone. */
  noticeAbove?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * "Estimate a change" for a self-employed person: one input in pounds, since their pension is paid
 * from their own bank account and not as a share of pay. The outcome is the same one an employed
 * person sees (`PensionTakeHomeEffect`). Nothing is saved.
 */
export const OwnContributionScenario: FC<OwnContributionScenarioProps> = ({
  scenario,
  own,
  hasIncome,
  takeHomeFacts,
  today,
  showsOtherTaxFigure = false,
  noticeAbove = false,
  open,
  onOpenChange,
}) => {
  const { monthly } = scenario.values;
  const effect = useMemo(
    () => selectOwnContributionChange(takeHomeFacts, own.savedMonthly, monthly, { now: today }),
    [takeHomeFacts, own.savedMonthly, monthly, today],
  );
  const showsTax = hasIncome && effect.isUnverified;
  const notice = (
    <ProjectionNotice
      lead={showsTax || showsOtherTaxFigure ? DELTA_PANEL_COPY.unverifiedBanner : undefined}
      leadOnly={noticeAbove}
    />
  );

  if (!hasIncome) {
    return (
      <ScenarioZone
        id={PENSION_SCENARIO_ZONE_ID}
        intro={ZONE.intro}
        notice={notice}
        title={ZONE.title}
      >
        <p className={noSalaryNote()}>
          {OWN_PENSION.noIncomeBefore}{" "}
          <Link className={noSalaryLink()} to="/app/profile#settings-age-and-pay">
            {ZONE.noSalaryLink}
          </Link>{" "}
          {ZONE.noSalaryAfter}
        </p>
      </ScenarioZone>
    );
  }

  return (
    <ScenarioZone
      collapsible
      id={PENSION_SCENARIO_ZONE_ID}
      intro={ZONE.intro}
      isModified={scenario.isModified}
      notice={notice}
      open={open}
      showLabel={OWN_PENSION.show}
      summary={ownPensionZoneSummary(own.savedMonthly, monthly)}
      title={ZONE.title}
      onOpenChange={onOpenChange}
      onReset={scenario.reset}
    >
      <SimulatorSplitLayout
        content={<PensionTakeHomeEffect effect={effect} />}
        contentLabel="Your result"
        controls={
          <SliderField
            format="currency"
            helperText={ownContributionHelper(monthly, scenario.isEdited("monthly"), today)}
            label={OWN_PENSION.input}
            max={own.maxMonthly}
            min={0}
            step={STEP}
            value={monthly}
            onChange={(v) => scenario.set("monthly", v)}
          />
        }
        controlsLabel="Your input for this estimate"
        controlsSpan={4}
      />
    </ScenarioZone>
  );
};

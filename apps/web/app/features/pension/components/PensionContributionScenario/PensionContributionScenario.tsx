import {
  contributionChangeYearly,
  contributionInputMax,
  contributionMonthlyFromPercent,
  contributionSliderHelper,
  pensionZoneSummary,
  selectContributionChange,
} from "@flump/finance-engine";
import type { ProfileFacts } from "@flump/finance-engine";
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
import { PensionTakeHomeEffect } from "../PensionTakeHomeEffect/PensionTakeHomeEffect";
import { noSalaryLink, noSalaryNote } from "./PensionContributionScenario.styles";

export const PENSION_SCENARIO_ZONE_ID = "pension-scenario-zone";
export const PENSION_ZONE_TITLE = "Estimate a change";

/** The zone's one what-if input, in memory only (`useScenarioState`), seeded from saved data. */
type PensionContributionScenarioValues = {
  /** Your contribution as a percentage of salary (8 means 8%). */
  contributionPercent: number;
};

export type PensionContributionScenarioState = ScenarioState<PensionContributionScenarioValues>;

/** Whole percentages read "5%", others keep one decimal place: "5.5%". */
const percentDigits = (value: number | null | undefined): number =>
  typeof value === "number" && Number.isInteger(value) ? 0 : 1;

export interface PensionContributionScenarioProps {
  scenario: PensionContributionScenarioState;
  /** Saved salary. The zone asks for it when none is saved. */
  salary: number;
  hasSalary: boolean;
  /** Saved contribution, so the tool works out the change from it. */
  savedEmployeePercent: number;
  /** Saved profile facts for the take-home engine. Read only. */
  takeHomeFacts: ProfileFacts;
  /** True when the page shows another tax figure (the £100,000 line), so the notice needs the lead. */
  showsOtherTaxFigure?: boolean;
  /**
   * The zone sits below saved figures, so it starts closed. Pass `open` and `onOpenChange` when the
   * page opens it itself (the £100,000 line's "Model this contribution").
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const PENSION_ZONE_SHOW_LABEL = "Show estimate: change your contribution";
/** The zone's invitation under its heading, shown with or without a salary. */
export const PENSION_ZONE_INTRO =
  "Thinking about paying more or less into your pension? See how a different contribution would change your take-home pay.";

// Formats the pounds in the slider's helper text. The zone summary (from the engine) sits in
// ScenarioZone's summary line, which sets tabular-nums. SliderField's helper text does not set
// tabular-nums yet: a gap from before the S12 engine move, left for a packages/ui change.
const wholePounds = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

/**
 * The Pension page's one ScenarioZone (decision RD6): the effect of changing your contribution on
 * take-home pay. One input on the left, one outcome on the right. Pension projections live on the
 * Retirement page. The standard "Unverified estimate" sentence leads the zone's one notice whenever
 * a tax figure is shown.
 */
export const PensionContributionScenario: FC<PensionContributionScenarioProps> = ({
  scenario,
  salary,
  hasSalary,
  savedEmployeePercent,
  takeHomeFacts,
  showsOtherTaxFigure = false,
  open,
  onOpenChange,
}) => {
  const { values } = scenario;
  // The change, its take-home effect and the input's ceiling are the engine's (E12 S12).
  const deltaYear = contributionChangeYearly(
    salary,
    values.contributionPercent,
    savedEmployeePercent,
  );
  const effect = useMemo(
    () => selectContributionChange(takeHomeFacts, deltaYear),
    [takeHomeFacts, deltaYear],
  );
  const showsTax = hasSalary && effect.isUnverified;
  const notice = (
    <ProjectionNotice
      lead={showsTax || showsOtherTaxFigure ? DELTA_PANEL_COPY.unverifiedBanner : undefined}
    />
  );

  if (!hasSalary) {
    return (
      <ScenarioZone
        id={PENSION_SCENARIO_ZONE_ID}
        intro={PENSION_ZONE_INTRO}
        notice={notice}
        title={PENSION_ZONE_TITLE}
      >
        <p className={noSalaryNote()}>
          Add your salary in{" "}
          <Link className={noSalaryLink()} to="/app/profile#settings-age-and-pay">
            Profile
          </Link>{" "}
          to see the effect of a change on your take-home pay.
        </p>
      </ScenarioZone>
    );
  }

  return (
    <ScenarioZone
      collapsible
      id={PENSION_SCENARIO_ZONE_ID}
      isModified={scenario.isModified}
      notice={notice}
      open={open}
      intro={PENSION_ZONE_INTRO}
      showLabel={PENSION_ZONE_SHOW_LABEL}
      summary={pensionZoneSummary(
        salary,
        savedEmployeePercent,
        values.contributionPercent,
        scenario.isModified,
      )}
      title={PENSION_ZONE_TITLE}
      onOpenChange={onOpenChange}
      onReset={scenario.reset}
    >
      <SimulatorSplitLayout
        content={<PensionTakeHomeEffect effect={effect} />}
        contentLabel="Your result"
        controls={
          <SliderField
            format="percent"
            fractionDigits={percentDigits(values.contributionPercent)}
            helperText={contributionSliderHelper(
              contributionMonthlyFromPercent(values.contributionPercent, { annualSalary: salary }),
              scenario.isEdited("contributionPercent"),
              wholePounds.format,
            )}
            label="Your contribution"
            max={contributionInputMax(savedEmployeePercent)}
            min={0}
            step={0.5}
            value={values.contributionPercent}
            onChange={(v) => scenario.set("contributionPercent", v)}
          />
        }
        controlsLabel="Your input for this estimate"
        controlsSpan={4}
      />
    </ScenarioZone>
  );
};

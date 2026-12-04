import { payRiseSavedValues } from "@flump/finance-engine/calculators";
import type { PayRiseSaved } from "@flump/finance-engine/calculators";
import { MarginalRateExplorer } from "@repo/ui";
import type { MarginalRateExplorerValues } from "@repo/ui";
import type { FC } from "react";
import { useScenarioState } from "~/hooks/useScenarioState";
import type { ScenarioState } from "~/hooks/useScenarioState";
import { nextPoundRoot } from "./NextPoundExplorer.styles";

/** Saved details the explorer starts from. Read only: nothing here writes back. */
export type NextPoundSaved = PayRiseSaved;

export type NextPoundScenario = ScenarioState<MarginalRateExplorerValues>;

/**
 * Explorer values seeded from saved details: the engine's `payRiseSavedValues`. With no saved
 * salary the example defaults stand.
 */
export const nextPoundSavedValues = (saved: NextPoundSaved): MarginalRateExplorerValues =>
  payRiseSavedValues(saved);

/** In-memory what-if state for the explorer, seeded from saved details. Never saved anywhere. */
export function useNextPoundScenario(saved: NextPoundSaved): NextPoundScenario {
  // The values are all primitives, and useScenarioState compares them shallowly, so a fresh
  // object each render does not reseed the scenario.
  return useScenarioState(nextPoundSavedValues(saved));
}

export interface NextPoundExplorerProps {
  scenario: NextPoundScenario;
  /** True when the page's one notice already leads with the "Unverified estimate" sentence. */
  unverifiedInPageNotice?: boolean;
}

/** "The next £1,000" tool for the take-home ScenarioZone. */
export const NextPoundExplorer: FC<NextPoundExplorerProps> = ({
  scenario,
  unverifiedInPageNotice = false,
}) => (
  <div className={nextPoundRoot()} data-testid="next-pound-explorer" id="next-pound-explorer">
    {/* Always inside a ScenarioZone or a page that shows the notice, so the panel leaves it out. */}
    <MarginalRateExplorer
      headingLevel="h3"
      inScenarioZone
      showNotice={false}
      unverifiedInPageNotice={unverifiedInPageNotice}
      values={scenario.values}
      onChange={scenario.set}
    />
  </div>
);

export default NextPoundExplorer;

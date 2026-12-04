import { sampleScenario } from "../../features/retirement/retirementSample";
import type { RetirementPotChartProps } from "./RetirementPotChart";

const middle = sampleScenario().scenario.result;
const lower = sampleScenario({ growthCase: "lower" }).scenario.result;

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories): the sample
 * household's pot by age (`retirementSample.ts`), from the engine, in two growth cases.
 */
export const retirementPotChartStates = {
  middle: { points: middle?.accumulation ?? [], growthCase: "middle" },
  lower: { points: lower?.accumulation ?? [], growthCase: "lower" },
} satisfies Record<string, RetirementPotChartProps>;

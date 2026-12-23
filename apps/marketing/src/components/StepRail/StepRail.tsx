import type { FC } from "react";
import { rail, railStep, railText, stepNumber } from "./StepRail.styles";

/** A step's number on its circle. Read out too: the lists it sits in show no markers of their own. */
export const StepNumber: FC<{ value: number }> = ({ value }) => (
  <span className={stepNumber} data-step-number="">
    {value}
  </span>
);

export interface StepRailProps {
  /** The steps in order, each one short sentence. */
  steps: ReadonlyArray<string>;
}

/**
 * Two to four short steps, numbered down a line. Still at all times, so it can hold set-up steps
 * (UX-GUIDELINES MK15).
 */
export const StepRail: FC<StepRailProps> = ({ steps }) => (
  <ol className={rail}>
    {steps.map((step, index) => (
      <li className={railStep} key={step}>
        <StepNumber value={index + 1} />
        <span className={railText}>{step}</span>
      </li>
    ))}
  </ol>
);

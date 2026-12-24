import type { FC } from "react";
import type { ChartTone } from "../../utils/chartTone";
import { AmountBars } from "../AmountBars/AmountBars";
import type { AmountBar } from "../AmountBars/AmountBars";

export interface TakenOff {
  /** Unique in the picture. */
  name: string;
  amount: number;
  tone: ChartTone;
}

export interface RunningTotalProps {
  /** Names the picture for a screen reader. */
  label: string;
  /** The amount it starts from. */
  start: TakenOff;
  /** What comes off, in order. Together no more than the start. */
  takenOff: ReadonlyArray<TakenOff>;
  /** What the rest is called. Its amount is worked out here, so the bars always meet. */
  left: Omit<TakenOff, "amount">;
}

const inPence = (amount: number) => Math.round(amount * 100);

/**
 * One amount stepping down to what is left of it: each part that comes off starts where the one
 * before it ended, and the last bar is the rest. A screen reader hears which rows are taken off.
 */
export const RunningTotal: FC<RunningTotalProps> = ({ label, start, takenOff, left }) => {
  const steps: Array<AmountBar> = [];
  let rest = inPence(start.amount);
  for (const part of takenOff) {
    rest -= inPence(part.amount);
    steps.push({ ...part, from: rest / 100, spoken: "taken off" });
  }
  return (
    <AmountBars bars={[start, ...steps, { ...left, amount: rest / 100 }]} label={label} tracks />
  );
};

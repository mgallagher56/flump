import type { FC } from "react";
import { block, blocks, figure } from "./MonthBlocks.styles";

export interface MonthBlocksProps {
  /** Whole months covered. */
  months: number;
  /** How many blocks to draw: a scale to count against, not a target. */
  of?: number;
}

/**
 * Breathing room as blocks, one a month: filled for each month covered, a dashed outline for the
 * rest. The months are written above, so the blocks are hidden from a screen reader.
 */
export const MonthBlocks: FC<MonthBlocksProps> = ({ months, of = 6 }) => (
  <div>
    <p className={figure}>
      {months} {months === 1 ? "month" : "months"}
    </p>
    <div aria-hidden="true" className={blocks}>
      {Array.from({ length: Math.max(of, months) }, (_, index) => index + 1).map((month) => (
        <span
          className={block({ covered: month <= months })}
          data-month={month <= months ? "covered" : "open"}
          key={month}
        />
      ))}
    </div>
  </div>
);

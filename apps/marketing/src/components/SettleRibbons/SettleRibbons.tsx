import { VisuallyHidden } from "@repo/ui";
import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import { formatGbpPence } from "../../utils/pounds";
import { ribbonLayout } from "./ribbonLayout";
import type { RibbonEnd, SettlePayment } from "./ribbonLayout";
import { endAmount, endName, flow, plot, ribbon } from "./SettleRibbons.styles";

export interface SettleRibbonsProps {
  /** Who pays whom, as the engine's `settleUp` lists them. Three people a side at most fit. */
  payments: ReadonlyArray<SettlePayment>;
}

/** One side's names and amounts, each level with the middle of its ribbons. */
const Side: FC<{ ends: ReadonlyArray<RibbonEnd>; side: "left" | "right" }> = ({ ends, side }) => {
  const at =
    side === "left"
      ? ({ textAnchor: "start", x: "0" } as const)
      : ({ textAnchor: "end", x: "100%" } as const);
  return (
    <svg aria-hidden="true" className={plot} focusable="false">
      {ends.map((end) => (
        <g key={end.id}>
          <text {...at} className={endName} dy="-3" y={`${end.middle}%`}>
            {end.name}
          </text>
          <text {...at} className={endAmount} dy="16" y={`${end.middle}%`}>
            {side === "right" && "gets "}
            {formatGbpPence(end.total)}
          </text>
        </g>
      ))}
    </svg>
  );
};

/**
 * One way to settle up, drawn: who pays on the left, who is paid on the right, and a ribbon between
 * them as thick as the amount. A screen reader hears each payment as a sentence instead.
 */
export const SettleRibbons: FC<SettleRibbonsProps> = ({ payments }) => {
  const { payers, paid, ribbons } = ribbonLayout(payments);
  return (
    <div>
      <VisuallyHidden>
        {payments
          .map(({ from, to, amount }) => `${from.name} pays ${to.name} ${formatGbpPence(amount)}.`)
          .join(" ")}
      </VisuallyHidden>
      <div aria-hidden="true" className={flow}>
        <Side ends={payers} side="left" />
        <svg
          aria-hidden="true"
          className={plot}
          focusable="false"
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
        >
          {ribbons.map(({ id, tone, path }) => (
            <g className={chartTone({ tone })} key={id}>
              <path className={ribbon} d={path} data-ribbon={id} />
            </g>
          ))}
        </svg>
        <Side ends={paid} side="right" />
      </div>
    </div>
  );
};

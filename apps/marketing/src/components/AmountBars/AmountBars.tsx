import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { formatGbpPence } from "../../utils/pounds";
import { amountFill, hidden, rows, track, trackFill, words } from "./AmountBars.styles";

export interface AmountBar {
  /** Unique in the list. */
  name: string;
  amount: number;
  tone: ChartTone;
  /** Where the bar starts, for one that carries on from another. £0 if not given. */
  from?: number;
  /** The whole this amount is part of: the bar is then its share of that, not of the widest bar. */
  of?: number;
  /** Said after the name to a screen reader, for what only the bar's place shows. */
  spoken?: string;
}

export interface AmountBarsProps {
  /** Names the list for a screen reader. */
  label: string;
  bars: ReadonlyArray<AmountBar>;
  /** Shows the full width behind each bar, where a bar's place in it matters. */
  tracks?: boolean;
  /** How an amount is written; to the penny unless told otherwise. */
  format?: (amount: number) => string;
}

const pct = (value: number) => `${value.toFixed(2)}%`;

/**
 * Named amounts one under another, each a bar on one scale from £0 to the furthest any bar reaches.
 * The words beside each bar say the same, so the drawing is hidden from assistive technology.
 */
export const AmountBars: FC<AmountBarsProps> = ({
  label,
  bars,
  tracks = false,
  format = formatGbpPence,
}) => {
  const top = Math.max(0, ...bars.map(({ from = 0, amount }) => from + amount));
  const share = (value: number, whole = top) => pct(whole > 0 ? (value / whole) * 100 : 0);
  return (
    <ul aria-label={label} className={rows}>
      {bars.map(({ name, amount, tone, from = 0, of, spoken }) => (
        <li key={name}>
          <div className={words}>
            <span>
              {name}
              {spoken && <span className={hidden}>, {spoken}</span>}
            </span>{" "}
            <strong>
              {format(amount)}
              {of !== undefined && ` of ${format(of)}`}
            </strong>
          </div>
          <svg aria-hidden="true" className={`${track} ${chartTone({ tone })}`} focusable="false">
            {tracks && <rect className={trackFill} height="100%" rx="5" width="100%" />}
            <rect
              className={amountFill}
              data-amount-bar={name}
              height="100%"
              rx="5"
              width={share(amount, of)}
              x={share(from, of)}
            />
          </svg>
        </li>
      ))}
    </ul>
  );
};

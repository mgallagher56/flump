import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { formatGbpPence } from "../../utils/pounds";
import { PersonMark } from "../PersonMark/PersonMark";
import { balanceBar, people, person, standing, track, zeroLine } from "./BalanceBars.styles";

export interface PersonBalance {
  id: string;
  name: string;
  tone: ChartTone;
  /** Above zero they are owed this much; below zero they owe it (the engine's `groupBalances`). */
  balance: number;
}

export interface BalanceBarsProps {
  /** Names the list for a screen reader. */
  label: string;
  balances: ReadonlyArray<PersonBalance>;
}

const words = (balance: number) =>
  balance > 0 ? "is owed" : balance < 0 ? "owes" : "is settled up";

/**
 * Who is owed and who owes, either side of one zero line on one scale: owed to the right, owing to
 * the left. The line sits where the longest bar each way just fits. Each bar's words say the same
 * beside it, so the drawing is hidden from assistive technology and the side is never colour alone.
 */
export const BalanceBars: FC<BalanceBarsProps> = ({ label, balances }) => {
  const owing = Math.max(0, ...balances.map((b) => -b.balance));
  const owed = Math.max(0, ...balances.map((b) => b.balance));
  const range = owing + owed;
  const zero = range > 0 ? (owing / range) * 100 : 50;
  return (
    <ul aria-label={label} className={people}>
      {balances.map(({ id, name, tone, balance }) => {
        const width = range > 0 ? (Math.abs(balance) / range) * 100 : 0;
        return (
          <li className={person} key={id}>
            <PersonMark name={name} tone={tone} />
            <div>
              <div className={standing}>
                <span>
                  {name} {words(balance)}
                </span>{" "}
                {balance !== 0 && <strong>{formatGbpPence(Math.abs(balance))}</strong>}
              </div>
              <svg aria-hidden="true" className={cx(track, chartTone({ tone }))} focusable="false">
                <rect
                  className={balanceBar}
                  data-balance-bar={id}
                  height="16"
                  rx="6"
                  width={`${width.toFixed(2)}%`}
                  x={`${(balance > 0 ? zero : zero - width).toFixed(2)}%`}
                  y="4"
                />
                <line
                  className={zeroLine}
                  x1={`${zero.toFixed(2)}%`}
                  x2={`${zero.toFixed(2)}%`}
                  y1="0"
                  y2="24"
                />
              </svg>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

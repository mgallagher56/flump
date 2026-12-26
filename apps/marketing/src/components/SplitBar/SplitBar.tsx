import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { formatGbpPence } from "../../utils/pounds";
import { ExampleLines } from "../ExampleLines/ExampleLines";
import { bar, keyEntry, mark, partKey, picture, segment, swatch } from "./SplitBar.styles";

export interface SplitPart {
  /** Unique in the bar. */
  id: string;
  /** Who or what the part is for. */
  name: string;
  amount: number;
  tone: ChartTone;
  /**
   * The words drawn on the part: an initial, a short name or its amount. Leave it out of a part too
   * narrow for it. Only `teal` is dark enough in light for small words: once any sit on another
   * tone, every mark in the bar is drawn large.
   */
  mark?: string;
  /** The part's entry in the key under the bar, for words that do not fit on it. */
  keyLabel?: string;
  faint?: boolean;
}

export interface SplitBarProps {
  /** Names the picture for a screen reader: "Dinner", "What each person pays". */
  label: string;
  parts: ReadonlyArray<SplitPart>;
  /** How an amount is written; to the penny unless told otherwise. */
  format?: (amount: number) => string;
  /** Lists every part and its amount under the bar. The list is then the bar's text. */
  list?: boolean;
  of?: { name: string; amount: number };
  grow?: boolean;
}

/** The space between two parts, as a percentage of the bar. */
const GAP = 1;

/** Where each part starts and how wide it is, as percentages of the bar. */
function placeParts(parts: ReadonlyArray<SplitPart>, whole = 0) {
  const total = Math.max(
    whole,
    parts.reduce((sum, part) => sum + part.amount, 0),
  );
  const room = 100 - GAP * (parts.length - 1);
  const placed: Array<{ part: SplitPart; x: number; width: number }> = [];
  let x = 0;
  for (const part of parts) {
    const width = total > 0 ? (part.amount / total) * room : 0;
    placed.push({ part, x, width });
    x += width + GAP;
  }
  return placed;
}

/**
 * One amount as a bar cut into its parts, each as wide as its share. The widths come from the
 * amounts and so do the words, so the two cannot disagree. A screen reader gets every name and
 * amount: from the list when there is one, else from the bar's own label.
 */
export const SplitBar: FC<SplitBarProps> = ({
  label,
  parts,
  format = formatGbpPence,
  list = false,
  of,
  grow = false,
}) => {
  const drawn = placeParts(parts, of?.amount);
  const named = parts.map((part) => `${part.name} ${format(part.amount)}`).join(", ");
  const words = of ? `${named}. ${of.name} ${format(of.amount)}` : named;
  const keyed = parts.filter((part) => part.keyLabel);
  const large = parts.some(
    (part) => part.mark?.length === 1 || (part.mark && part.tone !== "teal"),
  );
  return (
    <div className={picture({ grow })}>
      <svg
        aria-hidden={list || undefined}
        aria-label={list ? undefined : `${label}: ${words}`}
        className={bar({ grow, track: Boolean(of) })}
        focusable="false"
        role={list ? undefined : "img"}
      >
        {drawn.map(({ part, x, width }) => (
          <g className={chartTone({ tone: part.tone })} key={part.id}>
            <rect
              className={segment({ faint: part.faint })}
              data-split-part={part.id}
              height="100%"
              width={`${width.toFixed(2)}%`}
              x={`${x.toFixed(2)}%`}
            />
            {part.mark && (
              <text
                className={mark({ size: large ? "large" : "small", faint: part.faint })}
                dominantBaseline="central"
                textAnchor="middle"
                x={`${(x + width / 2).toFixed(2)}%`}
                y="50%"
              >
                {part.mark}
              </text>
            )}
          </g>
        ))}
      </svg>
      {keyed.length > 0 && (
        // Hidden: the bar's label, or the list, already says every name and amount.
        <p aria-hidden="true" className={partKey}>
          {keyed.map((part) => (
            <span className={keyEntry} key={part.id}>
              <span className={cx(swatch, chartTone({ tone: part.tone }))} />
              {part.keyLabel}
            </span>
          ))}
        </p>
      )}
      {list && (
        <ExampleLines
          rows={parts.map((part) => ({
            id: part.id,
            label: part.name,
            // A part with nothing written on it is found by its colour.
            swatch: parts.every((other) => other.mark) ? undefined : part.tone,
            faint: part.faint,
            value: format(part.amount),
          }))}
          ruleAbove
        />
      )}
    </div>
  );
};

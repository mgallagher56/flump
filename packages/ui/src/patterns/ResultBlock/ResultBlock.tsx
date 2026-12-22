import { useId } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { ChangingFigure } from "../../primitives/ChangingFigure/ChangingFigure";
import { InfoTip } from "../../primitives/InfoTip/InfoTip";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { resultBlock } from "./ResultBlock.styles";

export interface ResultBlockRow {
  label: ReactNode;
  value: ReactNode;
  /** Id for the row (also data-testid). */
  id?: string;
}

export interface ResultBlockProps {
  /** Names the figure: "Breathing room". Also the accessible name of the block. */
  label: string;
  /**
   * Keeps the label as the block's accessible name without drawing it. For a section whose header
   * already shows the same words, so they are not printed twice.
   */
  hideLabel?: boolean;
  /** Sits beside the label: an "Estimate" badge. */
  labelAddon?: ReactNode;
  /**
   * What the figure is and how it is worked out, in one or two plain sentences. Shown as an
   * `InfoTip` titled with the label, in the card's top right corner like KpiCard's `explain`
   * (owner, 20 December 2026). Not drawn while the label is hidden.
   */
  explain?: ReactNode;
  /** A few words read before the figure: "About". */
  leadIn?: ReactNode;
  /**
   * The section's key figure, already formatted ("1.5 months", or a `Money` with `size="inherit"`: any other Money size sets its own, smaller text style over the 36px). Null or undefined
   * shows `emptyPrompt` in the unset style: an unknown figure is never drawn as zero.
   */
  figure?: ReactNode;
  /** Shown in place of the figure when it is not known: "Not set", or a prompt to add details. */
  emptyPrompt?: ReactNode;
  /** One or two plain sentences under the figure. */
  note?: ReactNode;
  /**
   * Supporting rows: a label and its value. Usually one; two where the figure is the first divided
   * by the second (Budget's estimate: money to draw on, essential spending a month).
   */
  row?: ResultBlockRow | readonly [ResultBlockRow, ResultBlockRow];
  /** Id for the root element (also data-testid). */
  id?: string;
  className?: string;
}

/**
 * The result card (E17 5A, STYLE-GUIDE 12.5): one per section, for that section's key figure. A
 * label, an optional lead-in, the figure at 36px, a note and at most two supporting rows. It is a
 * plain card: never `surface.hero`, never a tint, never the accent.
 */
export const ResultBlock: FC<ResultBlockProps> = ({
  label,
  hideLabel = false,
  labelAddon,
  explain,
  leadIn,
  figure,
  emptyPrompt = "Not set",
  note,
  row,
  id = "result-block",
  className,
}) => {
  const labelId = useId();
  const slots = resultBlock();
  const known = figure !== null && figure !== undefined && figure !== false;
  const rows: ReadonlyArray<ResultBlockRow> = row === undefined ? [] : "label" in row ? [row] : row;
  return (
    <div
      aria-labelledby={labelId}
      className={cx(slots.root, className)}
      data-known={known ? "true" : "false"}
      data-testid={id}
      id={id}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a labelled group of one figure, not a form fieldset
      role="group"
    >
      {hideLabel ? (
        <VisuallyHidden id={labelId}>{label}</VisuallyHidden>
      ) : (
        <div className={slots.labelRow}>
          <p className={slots.label} id={labelId}>
            {label}
          </p>
          {labelAddon}
          {explain ? (
            <span className={slots.corner}>
              <InfoTip term={label}>{explain}</InfoTip>
            </span>
          ) : null}
        </div>
      )}
      {known ? (
        <p className={slots.answer}>
          {leadIn ? <span className={slots.leadIn}>{leadIn} </span> : null}
          <span className={slots.figure} data-slot="figure">
            <ChangingFigure>{figure}</ChangingFigure>
          </span>
        </p>
      ) : (
        <p className={slots.empty} data-slot="empty">
          {emptyPrompt}
        </p>
      )}
      {note ? <p className={slots.note}>{note}</p> : null}
      {rows.map((item, index) => (
        <dl className={slots.row} data-testid={item.id} id={item.id} key={item.id ?? index}>
          <dt className={slots.rowLabel}>{item.label}</dt>
          <dd className={slots.rowValue}>{item.value}</dd>
        </dl>
      ))}
    </div>
  );
};

export default ResultBlock;

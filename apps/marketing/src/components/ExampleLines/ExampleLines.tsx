import { StatusBadge } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { line, lineLabel, lineNote, lines, lineSwatch, swatch } from "./ExampleLines.styles";

interface ExampleLine {
  /** Unique in the list. */
  id: string;
  label: string;
  /** The colour of its part in the picture beside the list. */
  swatch?: ChartTone;
  faint?: boolean;
  /** Draws the swatch as the line it stands for, so colour is not the only cue. */
  dash?: "dotted" | "dashed";
  /** One word about the line, as a badge beside its label. */
  tag?: string;
  /** A quiet second line under the label: words, with an icon if it helps. */
  note?: ReactNode;
  value: string;
}

export interface ExampleLinesProps {
  rows: ReadonlyArray<ExampleLine>;
  /** A rule over the first line too, where the list sits under a picture. */
  ruleAbove?: boolean;
}

/** Named figures one under the other, with a hairline between them: a description list. */
export const ExampleLines: FC<ExampleLinesProps> = ({ rows, ruleAbove = false }) => (
  <dl className={lines({ ruleAbove })}>
    {rows.map((row) => (
      <div className={line} key={row.id}>
        <dt>
          <span className={lineLabel}>
            {row.swatch &&
              (row.dash ? (
                <svg
                  aria-hidden="true"
                  className={cx(lineSwatch({ dash: row.dash }), chartTone({ tone: row.swatch }))}
                  focusable="false"
                >
                  <line x1="2" x2="26" y1="6" y2="6" />
                </svg>
              ) : (
                <span
                  aria-hidden="true"
                  className={cx(swatch({ faint: row.faint }), chartTone({ tone: row.swatch }))}
                />
              ))}
            {row.label}
            {row.tag && (
              <>
                {" "}
                <StatusBadge size="sm" variant="neutral">
                  {row.tag}
                </StatusBadge>
              </>
            )}
          </span>
          {row.note && <span className={lineNote}>{row.note}</span>}
        </dt>
        <dd>{row.value}</dd>
      </div>
    ))}
  </dl>
);

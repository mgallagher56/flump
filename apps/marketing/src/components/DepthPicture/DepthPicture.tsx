import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { SplitBar } from "../SplitBar/SplitBar";
import type { SplitPart } from "../SplitBar/SplitBar";
import { bar, line, picture, target } from "./DepthPicture.styles";

export type DepthPictureKind = "tax-years" | "retirement" | "overpayment" | "joint-share";

export interface DepthPictureProps {
  kind: DepthPictureKind;
}

/** Heights out of 100: income, then costs, for each of four tax years. */
const TAX_YEARS = [
  { x: 0, income: 58, costs: 20 },
  { x: 26, income: 66, costs: 26 },
  { x: 52, income: 80, costs: 24 },
  { x: 78, income: 96, costs: 34 },
];

const LINES: Record<
  "retirement" | "overpayment",
  ReadonlyArray<{ d: string; tone: ChartTone; dash: "dotted" | "dashed" }>
> = {
  retirement: [{ d: "M0 98 Q55 88 100 38", tone: "sky", dash: "dotted" }],
  overpayment: [
    { d: "M0 6 Q55 34 100 98", tone: "apricot", dash: "dotted" },
    { d: "M0 6 Q42 34 72 98", tone: "teal", dash: "dashed" },
  ],
};

const JOINT: ReadonlyArray<SplitPart> = [
  { id: "you", name: "You", amount: 50, tone: "teal", mark: "50%", keyLabel: "You" },
  {
    id: "other",
    name: "Other person",
    amount: 50,
    tone: "sky",
    mark: "50%",
    keyLabel: "Other person",
  },
];

/**
 * A small picture of one of the deeper tools on the home page. Its shapes stand for no figures and
 * the sentence under it says what it shows, so it is hidden from a screen reader.
 */
export const DepthPicture: FC<DepthPictureProps> = ({ kind }) => {
  if (kind === "joint-share") {
    return (
      <div aria-hidden="true" data-depth-picture={kind}>
        <SplitBar format={(share) => `${share}%`} label="A joint account" parts={JOINT} />
      </div>
    );
  }
  if (kind === "tax-years") {
    return (
      <svg aria-hidden="true" className={picture} data-depth-picture={kind} focusable="false">
        {TAX_YEARS.map(({ x, income, costs }) => (
          <g key={x}>
            <rect
              className={cx(bar, chartTone({ tone: "teal" }))}
              height={`${income}%`}
              rx="4"
              width="10%"
              x={`${x}%`}
              y={`${100 - income}%`}
            />
            <rect
              className={cx(bar, chartTone({ tone: "sky" }))}
              height={`${costs}%`}
              rx="4"
              width="10%"
              x={`${x + 11}%`}
              y={`${100 - costs}%`}
            />
          </g>
        ))}
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      className={picture}
      data-depth-picture={kind}
      focusable="false"
      preserveAspectRatio="none"
      viewBox="0 0 100 100"
    >
      {kind === "retirement" && (
        <line
          className={target}
          vectorEffect="non-scaling-stroke"
          x1="0"
          x2="100"
          y1="14"
          y2="14"
        />
      )}
      {LINES[kind].map(({ d, tone, dash }) => (
        <path
          className={cx(line({ dash }), chartTone({ tone }))}
          d={d}
          key={tone}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
};

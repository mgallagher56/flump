import { HOME_LINE_BADGE } from "@flump/copy/homeLines";
import { chartColor, StatusBadge } from "@repo/ui";
import type { FC } from "react";
import { UnverifiedEstimateBadge } from "~/features/tax/components/UnverifiedEstimateBadge/UnverifiedEstimateBadge";
import type { HomeCardLineView } from "../../homeCardLines";
import type { HomeExtraCardView } from "../../homeExtraCards";
import { extraCardColour, isGraphColour } from "../../sectionColours";
import type { GraphColour, SectionColour } from "../../sectionColours";
import { EXTRA_CARD_ICONS } from "../../widgetIcons";
import { taxFigure } from "../TaxWidget/TaxWidget.styles";
import { WidgetCard } from "../WidgetCard/WidgetCard";
import { cardRow, cardRows, rowAmount, rowWords } from "./ExtraCard.styles";

export interface ExtraCardProps {
  view: HomeExtraCardView;
}

type Drawing = NonNullable<HomeExtraCardView["drawing"]>;

const INK: Readonly<Record<GraphColour, string>> = {
  teal: chartColor("series1"),
  sage: chartColor("series2"),
  apricot: chartColor("series3"),
  sky: chartColor("series6"),
};

/** Violet and rose stay on the card's edge and icon, so those cards draw in mint (MC1). */
const inkOf = (colour: SectionColour): string => INK[isGraphColour(colour) ? colour : "teal"];

/** The bar's own height, with the space above it that sets it apart from the words. */
const BAR = { space: 14, height: 8 };
const MONTHS = { space: 14, height: 48, least: 3 };

/** How far along something is. The figure and the line already say it, so it is not read out. */
const ProgressDrawing: FC<{ value: number; ink: string }> = ({ value, ink }) => (
  <svg aria-hidden="true" height={BAR.space + BAR.height} width="100%">
    {[
      { width: 1, opacity: 0.2 },
      { width: value, opacity: 1 },
    ].map(({ width, opacity }) => (
      <rect
        fill={ink}
        fillOpacity={opacity}
        height={BAR.height}
        key={opacity}
        rx={BAR.height / 2}
        width={`${width * 100}%`}
        y={BAR.space}
      />
    ))}
  </svg>
);

const MonthsDrawing: FC<{ drawing: Extract<Drawing, { kind: "months" }>; ink: string }> = ({
  drawing: { bars, marked, summary },
  ink,
}) => {
  const step = 100 / bars.length;
  return (
    <svg aria-label={summary} height={MONTHS.space + MONTHS.height} role="img" width="100%">
      {bars.map((bar, i) => {
        const height = Math.max(MONTHS.least, bar * MONTHS.height);
        return (
          <rect
            data-marked={i === marked ? "" : undefined}
            fill={ink}
            fillOpacity={i === marked ? 1 : 0.4}
            height={height}
            // A month is its place: there are always twelve.
            key={i}
            rx={2}
            width={`${step * 0.8}%`}
            x={`${step * (i + 0.1)}%`}
            y={MONTHS.space + MONTHS.height - height}
          />
        );
      })}
    </svg>
  );
};

const percent = (fraction: number): number => Math.round(fraction * 10_000) / 100;

/** An account's months as the section cards draw theirs. */
function lineOf(
  { points, summary, amounts, months }: Extract<Drawing, { kind: "line" }>,
  colour: SectionColour,
): HomeCardLineView | null {
  if (!isGraphColour(colour)) {
    return null;
  }
  return {
    colour,
    summary,
    estimate: null,
    notes: [],
    recorded: points.map((y, i) => [percent(i / (points.length - 1)), percent(1 - y)]),
    ahead: [],
    ticks: [0, 100],
    labels: [
      { text: amounts.first, row: "amount", x: 0, hideBelow: "5.25rem" },
      { text: amounts.last, row: "amount", x: 100, hideBelow: "3.5rem" },
      { text: months.first, row: "month", x: 0, hideBelow: "7.6rem" },
      { text: months.last, row: "month", x: 100, hideBelow: "3.5rem" },
    ],
    checkedIn: true,
  };
}

/** A card the person added to Home, drawn as the section cards are. */
export const ExtraCard: FC<ExtraCardProps> = ({ view }) => {
  const { item, card, title, label, figure, line, rows, drawing, badge, link } = view;
  const id = item.replace(":", "-");
  const colour = extraCardColour(card);
  const ink = inkOf(colour);
  return (
    <WidgetCard
      colour={colour}
      figure={
        <span className={taxFigure()}>
          <span>{figure}</span>
          {badge === "unverified" ? (
            <UnverifiedEstimateBadge figureAside id={`${id}-unverified`} />
          ) : badge === "estimate" ? (
            <StatusBadge data-figure-aside="" size="sm" variant="neutral">
              {HOME_LINE_BADGE}
            </StatusBadge>
          ) : null}
        </span>
      }
      graph={drawing?.kind === "line" ? lineOf(drawing, colour) : null}
      icon={EXTRA_CARD_ICONS[card]}
      id={id}
      label={label}
      line={line}
      link={link}
      more={
        <>
          {drawing?.kind === "progress" ? (
            <ProgressDrawing ink={ink} value={drawing.value} />
          ) : null}
          {drawing?.kind === "months" ? <MonthsDrawing drawing={drawing} ink={ink} /> : null}
          {rows.length > 0 ? (
            <dl className={cardRows()}>
              {rows.map((row, i) => (
                <div className={cardRow()} key={`${i}${row.label}`}>
                  <dt className={rowWords()}>{row.label}</dt>
                  <dd className={rowAmount()}>{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </>
      }
      title={title}
    />
  );
};

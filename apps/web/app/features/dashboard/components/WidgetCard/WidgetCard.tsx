import { HOME_CARD_NOT_SET } from "@flump/copy/homeCards";
import { HOME_LINE_BADGE } from "@flump/copy/homeLines";
import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine";
import type { IconComponent } from "@flump/icons/web";
import { FigureWorking, Icon, IconTile, StatusBadge, usePointerLight } from "@repo/ui";
import type { FigureWorkingId } from "@repo/ui";
import { ArrowRight } from "lucide-react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import type { DashboardWidgetKey } from "~/utils/pageConfig";
import type { HomeCardLineView } from "../../homeCardLines";
import { SECTION_COLOURS, SECTION_TILE_TONE } from "../../sectionColours";
import { HomeLineGraph } from "../HomeLineGraph/HomeLineGraph";
import {
  widgetCard,
  widgetEstimate,
  widgetFigure,
  widgetFooter,
  widgetGraph,
  widgetHeader,
  widgetLabel,
  widgetLabelRow,
  widgetLine,
  widgetLink,
  widgetText,
  widgetTitle,
  widgetTop,
  widgetUnset,
  widgetWorkingWrap,
} from "./WidgetCard.styles";

interface WidgetCardLink {
  to: string;
  label: string;
}

export interface WidgetCardProps {
  /** The section, e.g. "debt". Builds the ids and picks the section's colour. */
  id: DashboardWidgetKey;
  /** The section's name, shown as the card heading. */
  title: string;
  icon: IconComponent;
  /** What the figure is ("Savings and investments"). */
  label: string;
  /** The card's one figure. `null` shows "Not set" (E16 P3.1). */
  figure: ReactNode | null;
  /** One line of text. */
  line: ReactNode;
  graph?: HomeCardLineView | null;
  /** The card's one link. */
  link: WidgetCardLink;
  /** Engine-built working explaining how the card's figure is calculated (W5 / G15). */
  working?: FigureWorkingModel | null;
  /** Optional explicit id for the FigureWorking trigger/popover pair (defaults to `${cardId}-working`). */
  workingId?: FigureWorkingId;
}

const withGraphNotes = (
  working: FigureWorkingModel,
  notes: ReadonlyArray<string>,
): FigureWorkingModel => ({
  ...working,
  notes: [...(working.notes ?? []), ...notes],
  ...(working.layoutNotes ? { layoutNotes: [...working.layoutNotes, ...notes] } : null),
});

/**
 * One dashboard section card (E16 P1.8): icon tile, one figure, one line of text, a small graph
 * where Flump has the months to draw, and one link, in its section's colour.
 */
export const WidgetCard: FC<WidgetCardProps> = ({
  id,
  title,
  icon,
  label,
  figure,
  line,
  graph: savedGraph = null,
  link,
  working,
  workingId,
}) => {
  const lightRef = usePointerLight<HTMLElement>();
  const cardId = `widget-card-${id}`;
  const titleId = `${cardId}-title`;
  // One colour per section, on the top edge and the icon tile (see sectionColours.ts).
  const colour = SECTION_COLOURS[id];
  const graph = figure === null ? null : savedGraph;
  const hasGraph = graph !== null;
  return (
    <section
      aria-labelledby={titleId}
      className={widgetCard({ colour, graph: hasGraph })}
      data-card=""
      data-elevation="interactive"
      data-grain="figure"
      data-material="plain"
      data-pointer-light=""
      data-radius="card"
      data-section-card={id}
      data-section-colour={colour}
      data-surface="default"
      data-testid={cardId}
      id={cardId}
      ref={lightRef}
    >
      <div className={widgetTop()}>
        <header className={widgetHeader()}>
          <IconTile colouredIcon icon={icon} tone={SECTION_TILE_TONE[colour]} />
          <h3 className={widgetTitle()} data-testid={titleId} id={titleId}>
            {title}
          </h3>
          {/* The info button in the card's top right corner (Marc, 20 Dec 2026, H7). */}
          {figure !== null && working ? (
            <span className={widgetWorkingWrap()}>
              <FigureWorking
                id={workingId ?? `${cardId}-working`}
                working={graph ? withGraphNotes(working, graph.notes) : working}
              />
            </span>
          ) : null}
        </header>
      </div>
      <div className={widgetText({ graph: hasGraph })}>
        <div className={widgetLabelRow()}>
          <p className={widgetLabel()}>{label}</p>
        </div>
        {figure === null ? (
          <p className={widgetUnset()} data-unknown="true">
            {HOME_CARD_NOT_SET}
          </p>
        ) : (
          <p className={widgetFigure()} data-widget-figure="">
            {figure}
          </p>
        )}
        {graph?.estimate ? (
          <p className={widgetEstimate()} data-widget-estimate="">
            <StatusBadge>{HOME_LINE_BADGE}</StatusBadge> <span>{graph.estimate}</span>
          </p>
        ) : (
          <p className={widgetLine()}>{line}</p>
        )}
      </div>
      {graph ? (
        <div className={widgetGraph()}>
          <HomeLineGraph id={`${cardId}-graph`} line={graph} />
        </div>
      ) : null}
      <div className={widgetFooter()}>
        <Link
          className={widgetLink()}
          data-testid={`${cardId}-link`}
          id={`${cardId}-link`}
          to={link.to}
        >
          {link.label}
          <Icon icon={ArrowRight} size="sm" />
        </Link>
      </div>
    </section>
  );
};

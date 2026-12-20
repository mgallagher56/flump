import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine";
import type { IconComponent } from "@flump/icons/web";
import { FigureWorking, Icon, IconTile, usePointerLight } from "@repo/ui";
import type { FigureWorkingId } from "@repo/ui";
import { ArrowRight } from "lucide-react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import type { DashboardWidgetKey } from "~/utils/pageConfig";
import { SECTION_COLOURS, SECTION_TILE_TONE } from "../../sectionColours";
import {
  widgetCard,
  widgetFigure,
  widgetFooter,
  widgetHeader,
  widgetLabel,
  widgetLabelRow,
  widgetLine,
  widgetLink,
  widgetTitle,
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
  /**
   * One line of text. It carries no figure (E16 P1.8), with one owner exception: the budget card's
   * "Breathing room: about 1.5 months" (15 November 2026).
   */
  line: ReactNode;
  /** The card's one link. */
  link: WidgetCardLink;
  /** Engine-built working explaining how the card's figure is calculated (W5 / G15). */
  working?: FigureWorkingModel | null;
  /** Optional explicit id for the FigureWorking trigger/popover pair (defaults to `${cardId}-working`). */
  workingId?: FigureWorkingId;
}

/**
 * One dashboard section card (E16 P1.8): icon tile, one figure, one line of text and one link,
 * in its section's colour (a top edge and the tile).
 * Nothing else: no badges, no second figures, no forecasts.
 */
export const WidgetCard: FC<WidgetCardProps> = ({
  id,
  title,
  icon,
  label,
  figure,
  line,
  link,
  working,
  workingId,
}) => {
  const lightRef = usePointerLight<HTMLElement>();
  const cardId = `widget-card-${id}`;
  const titleId = `${cardId}-title`;
  // One colour per section, on the top edge and the icon tile (see sectionColours.ts).
  const colour = SECTION_COLOURS[id];
  return (
    <section
      aria-labelledby={titleId}
      className={widgetCard({ colour })}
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
      <header className={widgetHeader()}>
        <IconTile colouredIcon icon={icon} tone={SECTION_TILE_TONE[colour]} />
        <h3 className={widgetTitle()} data-testid={titleId} id={titleId}>
          {title}
        </h3>
        {/* The info button in the card's top right corner (Marc, 20 Dec 2026, H7). */}
        {figure !== null && working ? (
          <span className={widgetWorkingWrap()}>
            <FigureWorking id={workingId ?? `${cardId}-working`} working={working} />
          </span>
        ) : null}
      </header>
      <div className={widgetLabelRow()}>
        <p className={widgetLabel()}>{label}</p>
      </div>
      {figure === null ? (
        <p className={widgetUnset()} data-unknown="true">
          Not set
        </p>
      ) : (
        <p className={widgetFigure()} data-widget-figure="">
          {figure}
        </p>
      )}
      <p className={widgetLine()}>{line}</p>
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

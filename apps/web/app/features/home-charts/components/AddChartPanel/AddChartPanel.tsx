import { newHomeChart } from "@flump/api-contract";
import type { HomeChartType } from "@flump/api-contract";
import {
  HOME_CHART_AREAS,
  HOME_CHART_EMPTY,
  HOME_CHART_NAMES,
  HOME_CHARTS,
} from "@flump/copy/homeCharts";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartData, HomeChartFigures } from "@flump/finance-engine/home-charts";
import { CircleCheck } from "@flump/icons/web";
import { Heading, Icon, IconTile, Sheet, StatusBadge } from "@repo/ui";
import { homeChartScene } from "@repo/ui/home-charts";
import { useMemo } from "react";
import type { FC } from "react";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import { HOME_CHART_ICONS } from "../../homeChartIcons";
import { SceneMarks } from "../HomeChartDrawing/HomeChartDrawing";
import {
  areaSection,
  kindBadge,
  kindCard,
  kindHint,
  kindList,
  kindName,
  kindPicture,
  panelStack,
  panelText,
} from "./AddChartPanel.styles";

export interface AddChartPanelProps {
  open: boolean;
  data: HomeChartData;
  /** The kinds of chart on Home now. */
  onHome: ReadonlyArray<HomeChartType>;
  /** The kinds this person can add: all of them with Flump Plus, else a default they took off. */
  canAdd: (type: HomeChartType) => boolean;
  /** Home holds as many charts as it can. */
  isFull: boolean;
  /** Adding any chart but a default is part of Flump Plus, which this person does not have. */
  needsPlus: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (type: HomeChartType) => void;
  returnFocusTo: () => HTMLElement | null;
}

const PICTURE_WIDTH = 340;
/** Wide enough for the dates to sit along a line. */
const DATES_WIDTH = 700;

interface PictureProps {
  type: HomeChartType;
  figures: HomeChartFigures;
}

/** The person's own figures drawn small, or the chart's stamp while it has none. */
const Picture: FC<PictureProps> = ({ type, figures }) => {
  const scene = useMemo(
    () =>
      homeChartScene(figures, {
        width: type === "datesAhead" ? DATES_WIDTH : PICTURE_WIDTH,
        textScale: 1,
      }),
    [type, figures],
  );
  return (
    <span aria-hidden="true" className={kindPicture()}>
      {scene && scene.height > 0 ? (
        <svg
          aria-hidden="true"
          focusable="false"
          height="88"
          width="100%"
          viewBox={`-4 -4 ${scene.width + 8} ${scene.height + 8}`}
        >
          <SceneMarks scene={scene} />
        </svg>
      ) : (
        <IconTile {...HOME_CHART_ICONS[type]} />
      )}
    </span>
  );
};

interface KindProps {
  type: HomeChartType;
  data: HomeChartData;
  isOnHome: boolean;
}

/** One kind of chart: its picture, its name, and what it shows or still needs. */
const Kind: FC<KindProps> = ({ type, data, isOnHome }) => {
  const figures = useMemo(() => selectHomeChart(newHomeChart(type, type), data), [type, data]);
  const { name, hint } = HOME_CHART_NAMES[type];
  // Figures the chart leaves out to begin with are there to be counted, so nothing is missing.
  const need = figures.kind === "empty" && figures.need !== "leftOut" ? figures.need : null;
  return (
    <>
      <Picture figures={figures} type={type} />
      <span className={kindName()}>{name}</span>
      <span className={kindHint()}>{need ? HOME_CHART_EMPTY[need] : hint}</span>
      {isOnHome ? (
        <span className={kindBadge()}>
          <StatusBadge icon={<Icon icon={CircleCheck} size="sm" />} size="sm" variant="neutral">
            {HOME_CHARTS.onHome}
          </StatusBadge>
        </span>
      ) : null}
    </>
  );
};

/** "Add a chart": every kind, drawn from the person's own figures. */
export const AddChartPanel: FC<AddChartPanelProps> = ({
  open,
  data,
  onHome,
  canAdd,
  isFull,
  needsPlus,
  onOpenChange,
  onPick,
  returnFocusTo,
}) => (
  <Sheet
    id="add-chart-panel"
    open={open}
    returnFocusTo={returnFocusTo}
    side="right"
    title={HOME_CHARTS.add}
    onOpenChange={onOpenChange}
  >
    <div className={panelStack()}>
      <p className={panelText()}>{isFull ? HOME_CHARTS.most : HOME_CHARTS.addHint}</p>
      {needsPlus ? <PlusPrompt kind="homeCharts" refused /> : null}
      {HOME_CHART_AREAS.map(({ name, types }) => (
        <section className={areaSection()} key={name}>
          <Heading as="h3" size="sm">
            {name}
          </Heading>
          <ul className={kindList()}>
            {types.map((type) => {
              const pressable = !isFull && canAdd(type);
              const id = `add-chart-${type}`;
              const inside = <Kind data={data} isOnHome={onHome.includes(type)} type={type} />;
              return (
                <li key={type}>
                  {pressable ? (
                    <button
                      className={kindCard({ pressable })}
                      data-testid={id}
                      id={id}
                      type="button"
                      onClick={() => onPick(type)}
                    >
                      {inside}
                    </button>
                  ) : (
                    <div className={kindCard({ pressable })} data-testid={id} id={id}>
                      {inside}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  </Sheet>
);

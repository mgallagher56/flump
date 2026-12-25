import { newHomeChart } from "@flump/api-contract";
import type {
  HomeChart,
  HomeChartsChange,
  HomeChartType,
  SavedHomeCharts,
} from "@flump/api-contract";
import { HOME_CHART_NAMES, HOME_CHARTS, homeChartWords } from "@flump/copy/homeCharts";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartData } from "@flump/finance-engine/home-charts";
import { Plus } from "@flump/icons/web";
import { Button, Heading, Icon, InlineAlert, ProjectionNotice, VisuallyHidden } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { useHomeChartChoices } from "../../useHomeChartChoices";
import { AddChartPanel } from "../AddChartPanel/AddChartPanel";
import { ChartEditor } from "../ChartEditor/ChartEditor";
import { HomeChartCard, optionsButtonId } from "../HomeChartCard/HomeChartCard";
import { chartsFoot, chartsGrid, chartsRegion, chartsText } from "./HomeChartsSection.styles";

export interface HomeChartsSectionProps {
  data: HomeChartData;
  /** The person may add charts and change what one shows (Flump Plus). */
  canCustomise: boolean;
  saved: SavedHomeCharts;
  onSave: (change: HomeChartsChange) => Promise<void>;
  /** Home already carries its one projection notice for its cards. */
  pageHasNotice: boolean;
}

type Panel = { kind: "add" } | { kind: "edit"; chart: HomeChart; isNew: boolean } | null;

/** The half-width charts with no other beside them, which take the whole row so it has no hole. */
const aloneInRow = (charts: ReadonlyArray<HomeChart>): ReadonlySet<string> => {
  const alone = new Set<string>();
  let waiting: string | null = null;
  for (const { id, width } of charts) {
    if (width === "half") {
      waiting = waiting === null ? id : null;
    } else if (waiting !== null) {
      alone.add(waiting);
      waiting = null;
    }
  }
  return waiting === null ? alone : alone.add(waiting);
};

const ADD_ID = "home-charts-add";
const HEADING_ID = "home-charts-title";
const byId = (id: string) => document.getElementById(id);

/** The charts under Home's cards: the free ones, or the person's own with Flump Plus. */
export const HomeChartsSection: FC<HomeChartsSectionProps> = ({
  data,
  canCustomise,
  saved,
  onSave,
  pageHasNotice,
}) => {
  const hasFigures = (chart: HomeChart) => selectHomeChart(chart, data).kind !== "empty";
  const choices = useHomeChartChoices({ saved, canCustomise, hasFigures, onSave });
  const { charts, onHome, failed, isFull, isEmptied, canAdd } = choices;
  const { add, change, takeOff, move, bringBack } = choices;
  const [panel, setPanel] = useState<Panel>(null);
  // The button that opened the picker, which takes focus back when it closes.
  const [addFrom, setAddFrom] = useState(ADD_ID);
  const [status, setStatus] = useState("");
  // Where focus goes once the cards are drawn in their new order. A new object each time, so the
  // same button can take focus twice running.
  const [refocus, setRefocus] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (refocus) {
      byId(refocus.id)?.focus();
    }
  }, [refocus]);

  if (charts.length === 0 && !isEmptied) {
    return null;
  }

  const drawn = charts.map((chart) => ({ chart, figures: selectHomeChart(chart, data) }));
  const showsEstimate = drawn.some(({ chart, figures }) => homeChartWords(chart, figures)?.badge);
  const alone = aloneInRow(charts);
  const openPicker = (from: string) => {
    setAddFrom(from);
    setPanel({ kind: "add" });
  };

  const pick = (type: HomeChartType) => {
    if (canCustomise) {
      setPanel({ kind: "edit", chart: newHomeChart(type, crypto.randomUUID()), isNew: true });
      return;
    }
    setPanel(null);
    void add(newHomeChart(type, type));
  };

  return (
    <section
      aria-labelledby={HEADING_ID}
      className={chartsRegion()}
      data-testid="home-charts"
      id="home-charts"
    >
      <Heading as="h2" id={HEADING_ID} size="md" tabIndex={-1}>
        {HOME_CHARTS.heading}
      </Heading>
      {failed && !panel ? <InlineAlert tone="danger">{HOME_CHARTS.saveFailed}</InlineAlert> : null}
      {charts.length === 0 ? (
        <p className={chartsText()}>{HOME_CHARTS.noneShown}</p>
      ) : (
        <ul className={chartsGrid()}>
          {drawn.map(({ chart, figures }, i) => (
            <HomeChartCard
              chart={chart}
              figures={figures}
              isAlone={alone.has(chart.id)}
              isFirst={i === 0}
              isLast={i === drawn.length - 1}
              key={chart.id}
              onChange={() =>
                canCustomise
                  ? setPanel({ kind: "edit", chart, isNew: false })
                  : openPicker(optionsButtonId(chart.id))
              }
              onMove={(offset) => {
                setRefocus({ id: optionsButtonId(chart.id) });
                setStatus(
                  HOME_CHARTS.moved(
                    HOME_CHART_NAMES[chart.type].name,
                    i + 1 + offset,
                    drawn.length,
                  ),
                );
                void move(chart.id, offset);
              }}
              onTakeOff={() => {
                setRefocus({ id: HEADING_ID });
                setStatus(HOME_CHARTS.taken(HOME_CHART_NAMES[chart.type].name, drawn.length - 1));
                void takeOff(chart.id);
              }}
            />
          ))}
        </ul>
      )}
      <div className={chartsFoot()}>
        {charts.length === 0 ? (
          <Button
            data-testid="home-charts-bring-back"
            id="home-charts-bring-back"
            size="sm"
            variant="ghost"
            onClick={() => {
              setRefocus({ id: HEADING_ID });
              void bringBack();
            }}
          >
            {HOME_CHARTS.bringBack}
          </Button>
        ) : null}
        <Button
          aria-haspopup="dialog"
          data-testid={ADD_ID}
          flush="end"
          id={ADD_ID}
          size="sm"
          variant="ghost"
          onClick={() => openPicker(ADD_ID)}
        >
          <Icon icon={Plus} size="sm" stamp="small" />
          {HOME_CHARTS.add}
        </Button>
      </div>
      {/* The page's one notice, unless its cards already carry it. */}
      {showsEstimate && !pageHasNotice ? <ProjectionNotice /> : null}
      <VisuallyHidden aria-live="polite" id="home-charts-status">
        {status}
      </VisuallyHidden>
      <AddChartPanel
        canAdd={canAdd}
        data={data}
        isFull={isFull}
        needsPlus={!canCustomise}
        onHome={onHome}
        open={panel?.kind === "add"}
        returnFocusTo={() => byId(addFrom)}
        onOpenChange={(open) => setPanel(open ? { kind: "add" } : null)}
        onPick={pick}
      />
      {panel?.kind === "edit" ? (
        <ChartEditor
          chart={panel.chart}
          data={data}
          isNew={panel.isNew}
          key={panel.chart.id}
          open
          returnFocusTo={() => byId(panel.isNew ? ADD_ID : optionsButtonId(panel.chart.id))}
          onOpenChange={() => setPanel(null)}
          onSave={panel.isNew ? add : change}
        />
      ) : null}
    </section>
  );
};

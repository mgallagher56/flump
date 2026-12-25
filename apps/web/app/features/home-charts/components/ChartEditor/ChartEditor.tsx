import {
  HOME_CHART_MONTHS,
  HOME_CHART_SOURCES,
  HOME_CHART_VIEWS,
  HOME_CHART_WIDTHS,
} from "@flump/api-contract";
import type { HomeChart, HomeChartSource } from "@flump/api-contract";
import {
  HOME_CHART_NAMES,
  HOME_CHART_SOURCE_NAMES,
  HOME_CHART_VIEW_NAMES,
  HOME_CHART_WIDTH_NAMES,
  HOME_CHARTS,
  homeChartPartName,
  homeChartSpan,
} from "@flump/copy/homeCharts";
import { isPartCounted, selectHomeChart, togglePart } from "@flump/finance-engine/home-charts";
import type { HomeChartData, HomeChartPart } from "@flump/finance-engine/home-charts";
import {
  Button,
  Card,
  Checkbox,
  FormActions,
  IconTile,
  InlineAlert,
  Money,
  SegmentedControl,
  Sheet,
} from "@repo/ui";
import { homeChartPartTone } from "@repo/ui/home-charts";
import { useState } from "react";
import type { FC } from "react";
import { HOME_CHART_ICONS } from "../../homeChartIcons";
import { ToneSwatch } from "../HomeChartDrawing/HomeChartDrawing";
import { HomeChartFigure } from "../HomeChartFigure/HomeChartFigure";
import {
  editorPreview,
  editorStack,
  partAmount,
  partCheck,
  partName,
  partRow,
  partsGroup,
  partsLegend,
  partsList,
  previewStamp,
} from "./ChartEditor.styles";

export interface ChartEditorProps {
  open: boolean;
  /** The chart as it is on Home, or a new one with its default data. */
  chart: HomeChart;
  isNew: boolean;
  data: HomeChartData;
  onOpenChange: (open: boolean) => void;
  /** Saves the chart. False when it could not be saved: the panel stays open with the choices. */
  onSave: (chart: HomeChart) => Promise<boolean>;
  returnFocusTo: () => HTMLElement | null;
}

const options = <V extends string>(values: ReadonlyArray<V>, names: Readonly<Record<V, string>>) =>
  values.map((value) => ({ value, label: names[value] }));

/** Changes one chart, with a preview drawn from the person's own figures. */
export const ChartEditor: FC<ChartEditorProps> = ({
  open,
  chart,
  isNew,
  data,
  onOpenChange,
  onSave,
  returnFocusTo,
}) => {
  const [draft, setDraft] = useState(chart);
  const [single, setSingle] = useState(() =>
    chart.leftOut.some((key) => data.accounts.some(({ id }) => id === key)),
  );
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const figures = selectHomeChart(draft, data);
  const { parts } = figures;
  const sources: ReadonlyArray<HomeChartSource> = HOME_CHART_SOURCES[draft.type];
  const spans = HOME_CHART_MONTHS[draft.type];
  const hasSingle = parts.some(({ within }) => within && within.length > 0);
  const edit = (change: Partial<HomeChart>) => setDraft((was) => ({ ...was, ...change }));

  const save = async () => {
    setSaving(true);
    setFailed(false);
    const saved = await onSave(draft);
    setSaving(false);
    if (saved) {
      onOpenChange(false);
    } else {
      setFailed(true);
    }
  };

  const partItem = (part: HomeChartPart, nested: boolean) => {
    const id = `chart-part-${part.key}`;
    const within = part.within ?? [];
    const counted = within.filter((account) => isPartCounted(account, draft.leftOut)).length;
    const checked = isPartCounted(part, draft.leftOut);
    return (
      <li key={part.key}>
        <div className={partRow()}>
          <Checkbox
            checked={checked}
            className={partCheck()}
            data-testid={id}
            id={id}
            indeterminate={checked && within.length > 0 && counted < within.length}
            label={
              <span className={partName()}>
                {part.amount === null || nested ? null : (
                  <ToneSwatch tone={homeChartPartTone(draft.source, part)} />
                )}
                {homeChartPartName(draft.type, draft.source, part)}
              </span>
            }
            onChange={() => edit({ leftOut: togglePart(parts, draft.leftOut, part.key) })}
          />
          {part.amount === null ? null : (
            <span className={partAmount()}>
              <Money fractionDigits={0} size="sm" value={part.amount} />
            </span>
          )}
        </div>
        {single && within.length > 0 ? (
          <ul className={partsList({ nested: true })}>
            {within.map((account) => partItem(account, true))}
          </ul>
        ) : null}
      </li>
    );
  };

  return (
    <Sheet
      description={HOME_CHARTS.previewNote}
      footer={
        <FormActions>
          <Button
            data-testid="chart-editor-cancel"
            id="chart-editor-cancel"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {HOME_CHARTS.cancel}
          </Button>
          <Button
            data-testid="chart-editor-save"
            id="chart-editor-save"
            pending={saving}
            onClick={() => void save()}
          >
            {isNew ? HOME_CHARTS.addToHome : HOME_CHARTS.save}
          </Button>
        </FormActions>
      }
      id="chart-editor"
      open={open}
      returnFocusTo={returnFocusTo}
      side="right"
      title={HOME_CHART_NAMES[draft.type].name}
      onOpenChange={onOpenChange}
    >
      <div className={editorStack()}>
        <Card className={editorPreview()} grain="none" padding="sm">
          <div className={previewStamp()}>
            <IconTile {...HOME_CHART_ICONS[draft.type]} />
          </div>
          <HomeChartFigure chart={draft} figures={figures} id="chart-editor-preview" />
        </Card>
        {failed ? <InlineAlert tone="danger">{HOME_CHARTS.saveFailed}</InlineAlert> : null}
        {sources.length > 1 ? (
          <SegmentedControl
            data-testid="chart-editor-source"
            id="chart-editor-source"
            legend={HOME_CHARTS.shows}
            options={options(sources, HOME_CHART_SOURCE_NAMES)}
            value={sources.find((source) => source === draft.source) ?? null}
            onValueChange={(source) => edit({ source, leftOut: [] })}
          />
        ) : null}
        {parts.length > 0 ? (
          <fieldset className={partsGroup()}>
            <legend className={partsLegend()}>{HOME_CHARTS.counts}</legend>
            <ul className={partsList({ nested: false })}>
              {parts.map((part) => partItem(part, false))}
            </ul>
            {hasSingle ? (
              <Button
                data-testid="chart-editor-single"
                id="chart-editor-single"
                size="sm"
                variant="link"
                onClick={() => setSingle(!single)}
              >
                {single ? HOME_CHARTS.groupsOnly : HOME_CHARTS.singleAccounts}
              </Button>
            ) : null}
          </fieldset>
        ) : null}
        {spans.length > 1 ? (
          <SegmentedControl
            data-testid="chart-editor-months"
            id="chart-editor-months"
            legend={
              draft.type === "inAndOut" || draft.type === "datesAhead"
                ? HOME_CHARTS.ahead
                : HOME_CHARTS.back
            }
            options={spans.map((months) => ({ value: `${months}`, label: homeChartSpan(months) }))}
            value={`${draft.months}`}
            onValueChange={(months) => edit({ months: Number(months) })}
          />
        ) : null}
        <SegmentedControl
          data-testid="chart-editor-view"
          id="chart-editor-view"
          legend={HOME_CHARTS.view}
          options={options(HOME_CHART_VIEWS, HOME_CHART_VIEW_NAMES)}
          value={draft.view}
          onValueChange={(view) => edit({ view })}
        />
        <SegmentedControl
          data-testid="chart-editor-width"
          id="chart-editor-width"
          legend={HOME_CHARTS.width}
          options={options(HOME_CHART_WIDTHS, HOME_CHART_WIDTH_NAMES)}
          value={draft.width}
          onValueChange={(width) => edit({ width })}
        />
      </div>
    </Sheet>
  );
};

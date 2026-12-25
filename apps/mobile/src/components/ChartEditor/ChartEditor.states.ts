import { newHomeChart } from "@flump/api-contract";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { ChartEditorProps } from "./ChartEditor";

const base = { data: exampleHomeCharts(), offersWidth: false, onEdit: () => undefined };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const chartEditorStates = {
  line: { ...base, chart: newHomeChart("line", "line") },
  oneAccountOut: { ...base, chart: { ...newHomeChart("line", "line"), leftOut: ["isa"] } },
  onAWidePage: { ...base, chart: newHomeChart("taxSteps", "tax"), offersWidth: true },
} satisfies Record<string, ChartEditorProps>;

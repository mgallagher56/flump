import type { FC } from "react";
import { hasAreaCharts } from "../../utils/areaCharts";
import { lateChunk, LatePart } from "../../utils/latePart";
import type { AreaChartsProps } from "./AreaCharts";

const chunk = lateChunk("charts", () => import("./AreaCharts").then((m) => m.AreaCharts));

/** An area page's charts, which load after the page. Nothing loads for an area with none to show. */
export const LateAreaCharts: FC<AreaChartsProps> = (props) =>
  hasAreaCharts(props.area) && <LatePart key={props.area} chunk={chunk} props={props} />;

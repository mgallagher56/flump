import type { LoaderFunctionArgs } from "react-router";
import { loadHomeCharts } from "~/features/home-charts/homeCharts.server";

// Resource route (no default export): the saved figures behind the charts on Home.
export const loader = (args: LoaderFunctionArgs) => loadHomeCharts(args);

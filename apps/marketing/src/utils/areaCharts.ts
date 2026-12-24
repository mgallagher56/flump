import type { MoneyAreaKey } from "./featureLinks";
import { isAreaOpen } from "./openAreas";

/** The pages with a band of charts: the five areas and Connect AI. */
export type ChartsArea = MoneyAreaKey | "ai-connection";

/**
 * Whether an area's page has its band of charts. Savings and retirement waits for a switch: both of
 * its charts show something with one of its own. Small and with no charts in it, because each
 * page's first load carries it to know which tone the next band takes.
 */
export const hasAreaCharts = (area: ChartsArea) =>
  area !== "savings-and-pension" ||
  isAreaOpen("allowances") ||
  isAreaOpen("retirementSpendingByAge");

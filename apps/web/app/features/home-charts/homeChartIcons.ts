import type { HomeChartType } from "@flump/api-contract";
import {
  ArrowUpDown,
  Banknote,
  CalendarCheck,
  CalendarDays,
  ChartLine,
  ChartPie,
  Coins,
  LayoutGrid,
  PiggyBank,
  Receipt,
  Scale,
  TrendingUp,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import type { IconTileDomain } from "@repo/ui";

/** Each kind of chart's stamp, in the ink of the area it is about. */
export const HOME_CHART_ICONS: Readonly<
  Record<HomeChartType, { icon: IconComponent; domain: IconTileDomain }>
> = {
  pie: { icon: ChartPie, domain: "budget" },
  line: { icon: ChartLine, domain: "net-worth" },
  bar: { icon: Banknote, domain: "pay" },
  steps: { icon: TrendingUp, domain: "net-worth" },
  ownAndOwe: { icon: Scale, domain: "net-worth" },
  blocks: { icon: LayoutGrid, domain: "accounts" },
  goalMarks: { icon: PiggyBank, domain: "savings" },
  thenAndNow: { icon: ArrowUpDown, domain: "accounts" },
  inAndOut: { icon: Coins, domain: "budget" },
  datesAhead: { icon: CalendarDays, domain: "budget" },
  daysWorked: { icon: CalendarCheck, domain: "pay" },
  taxSteps: { icon: Receipt, domain: "tax" },
};

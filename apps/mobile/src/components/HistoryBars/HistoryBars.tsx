import { SHOW_DATA } from "@flump/copy/accounts";
import {
  barAmounts,
  INCOME_BY_YEAR,
  monthBarLabel,
  monthBarName,
  monthBarsSummary,
  PAID_EACH_MONTH,
  taxYearBarName,
  taxYearBarNote,
  taxYearBarsSummary,
} from "@flump/copy/barHistory";
import type { HistoryBar } from "@flump/finance-engine/bar-history";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { ValueBars } from "../ValueBars/ValueBars";
import { createStyles } from "./HistoryBars.styles";

export interface HistoryBarsProps {
  /** Oldest first, from `selectMonthBars` or `selectTaxYearBars`. */
  bars: ReadonlyArray<HistoryBar>;
  of: "invoices" | "businessPayments" | "taxYears";
  /** The amounts' currency; the person's own when left out. */
  currency?: string;
  testID: string;
}

const TAX_YEAR_LENGTH = "2026/27".length;

const MONTHS = {
  title: PAID_EACH_MONTH.title,
  digits: 2,
  nameLength: undefined,
  summary: monthBarsSummary,
  label: monthBarLabel,
  note: (b: HistoryBar) => (b.isCurrent ? PAID_EACH_MONTH.soFar : undefined),
  name: monthBarName,
} as const;

/** The words and amounts for each kind of record, as web's `HistoryBars`. */
const KINDS = {
  invoices: { ...MONTHS, counts: PAID_EACH_MONTH.invoicesNote },
  businessPayments: { ...MONTHS, counts: PAID_EACH_MONTH.businessNote },
  taxYears: {
    title: INCOME_BY_YEAR.title,
    digits: 0,
    nameLength: TAX_YEAR_LENGTH,
    summary: taxYearBarsSummary,
    label: (b: HistoryBar) => b.id,
    note: taxYearBarNote,
    name: taxYearBarName,
    counts: undefined,
  },
} as const;

/**
 * A page's own history as bars from zero, with every amount under "Show data". Nothing while there
 * is no history to draw.
 */
export function HistoryBars({ bars, of, currency, testID }: HistoryBarsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const kind = KINDS[of];
  if (bars.length === 0) {
    return null;
  }
  const amounts = barAmounts({
    currency,
    name: kind.nameLength,
    fractionDigits: kind.digits,
  });
  const summary = kind.summary(bars, amounts.exact);
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader title={kind.title} description={kind.counts} testID={`${testID}-title`} />
      <ValueBars
        amounts={amounts}
        bars={bars.map((b) => ({
          id: b.id,
          label: kind.label(b),
          note: kind.note(b),
          value: b.value,
        }))}
        summary={summary}
        testID={`${testID}-bars`}
        title={kind.title}
      />
      <Text color="secondary" tabular testID={`${testID}-summary`} {...SAID_BY_CHART}>
        {summary}
      </Text>
      <CollapsibleDrawer
        label={SHOW_DATA.show}
        openLabel={SHOW_DATA.hide}
        testID={`${testID}-data`}
      >
        <DataList
          caption={kind.title}
          rows={bars.map((b) => ({
            id: b.id,
            label: kind.name(b),
            figure: b.value === null ? INCOME_BY_YEAR.noFigureInTable : amounts.exact(b.value),
          }))}
          testID={`${testID}-rows`}
        />
      </CollapsibleDrawer>
    </View>
  );
}

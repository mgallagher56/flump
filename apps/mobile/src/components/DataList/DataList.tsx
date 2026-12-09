import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";
import { createStyles } from "./DataList.styles";

/** One line of the list: what it is, its figure already formatted, and a note. */
interface DataListRow {
  id: string;
  /** "October 2026", or an account's name. */
  label: string;
  /** "£186,550", "+£150". Tabular. */
  figure: string;
  /** What a screen reader hears for the figure when it differs ("up £150"). */
  spoken?: string;
  /**
   * A second figure, named, shown under the label and read after the first: an account's balance
   * in the latest month beside its change ("October 2026", "£1,765"), as web's table column.
   */
  detail?: { label: string; figure: string };
  /** How the figure was given ("Calculated", "Carried forward"); nothing for a typed one. */
  note?: string | null;
}

export interface DataListProps {
  rows: ReadonlyArray<DataListRow>;
  /** Read before the rows ("Net worth by month"), as web's table caption. */
  caption?: string;
  testID?: string;
}

/**
 * Months or accounts with one figure each, as web's "Show data" tables on a phone: what a screen
 * reader reads in place of a chart. Each line is one element ("October 2026, £186,550,
 * Calculated"). Figures in the ordinary text colour, whatever their sign. From 150% text the
 * figure goes under the label at the label's full width, so a label never shares its line with the
 * figure and splits mid-word ("Self-em / ployed profit", S13 device check at 200% on 320 points).
 */
export function DataList({ rows, caption, testID }: DataListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const figure = (text: string) => (
    <Text tabular style={stacked ? null : styles.figure}>
      {text}
    </Text>
  );
  return (
    <View style={styles.base} testID={testID}>
      {caption ? (
        <Text textStyle="label.md" color="secondary">
          {caption}
        </Text>
      ) : null}
      <Card padding="none">
        {rows.map((row, i) => (
          <View
            key={row.id}
            accessible
            accessibilityLabel={[
              row.label,
              row.spoken ?? row.figure,
              row.detail ? `${row.detail.label} ${row.detail.figure}` : null,
              row.note,
            ]
              .filter(Boolean)
              .join(", ")}
            style={[styles.row, i > 0 ? styles.divided : null]}
            testID={testID ? `${testID}-row-${row.id}` : undefined}
          >
            <View style={styles.label} testID={testID ? `${testID}-words-${row.id}` : undefined}>
              <Text wholeWords>{row.label}</Text>
              {/* Under the label, in the order a screen reader hears them. */}
              {stacked ? figure(row.figure) : null}
              {row.detail ? (
                <Text textStyle="body.sm" color="secondary" tabular>
                  {`${row.detail.label}: ${row.detail.figure}`}
                </Text>
              ) : null}
              {row.note ? (
                <Text textStyle="body.sm" color="secondary">
                  {row.note}
                </Text>
              ) : null}
            </View>
            {stacked ? null : figure(row.figure)}
          </View>
        ))}
      </Card>
    </View>
  );
}

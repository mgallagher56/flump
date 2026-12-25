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
  /** "£186,550", "+£150". Tabular. Left out where the note says it all ("Starts at £850 a month"). */
  figure?: string;
  /** What a screen reader hears for the figure when it differs ("up £150"). */
  spoken?: string;
  /**
   * A second figure, named, shown under the label and read after the first: an account's balance
   * in the latest month beside its change ("October 2026", "£1,765"), as web's table column.
   */
  detail?: { label: string; figure: string };
  /** Several named figures, one under the other, for a table of more than two columns. */
  details?: ReadonlyArray<{ label: string; figure: string }>;
  /** How the figure was given ("Calculated", "Carried forward"); nothing for a typed one. */
  note?: string | null;
  /**
   * The row that sums the rows above it (take-home pay under its deductions), as web's `total`: a
   * stronger line above and a semibold label and figure.
   */
  total?: boolean;
}

export interface DataListProps {
  rows: ReadonlyArray<DataListRow>;
  /** Read before the rows ("Net worth by month"), in the secondary label style. */
  caption?: string;
  /**
   * The caption titles a section of its own ("What changes each month", web's h3), so it is a
   * heading in the primary colour. Off for a caption that only names one group of a longer list
   * ("Age 61"), which would otherwise outrank the section title above it.
   */
  captionHeading?: boolean;
  testID?: string;
}

const detailsOf = ({ detail, details = [] }: DataListRow) =>
  detail ? [detail, ...details] : details;

/**
 * Months or accounts with one figure each, as web's "Show data" tables on a phone: what a screen
 * reader reads in place of a chart. Each line is one element ("October 2026, £186,550,
 * Calculated"). Figures in the ordinary text colour, whatever their sign. From 150% text the
 * figure goes under the label at the label's full width, so a label never shares its line with the
 * figure and splits mid-word ("Self-em / ployed profit", S13 device check at 200% on 320 points).
 */
export function DataList({ rows, caption, captionHeading = false, testID }: DataListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const figure = (text: string, total?: boolean) => (
    <Text tabular style={[stacked ? null : styles.figure, total ? styles.strong : null]}>
      {text}
    </Text>
  );
  return (
    <View style={styles.base} testID={testID}>
      {caption && captionHeading ? (
        <Text accessibilityRole="header" textStyle="heading.sm">
          {caption}
        </Text>
      ) : caption ? (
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
              ...detailsOf(row).map((detail) => `${detail.label} ${detail.figure}`),
              row.note,
            ]
              .filter(Boolean)
              .join(", ")}
            style={[styles.row, i > 0 ? styles.divided : null, row.total ? styles.totalRow : null]}
            testID={testID ? `${testID}-row-${row.id}` : undefined}
          >
            <View style={styles.label} testID={testID ? `${testID}-words-${row.id}` : undefined}>
              <Text wholeWords style={row.total ? styles.strong : null}>
                {row.label}
              </Text>
              {/* Under the label, in the order a screen reader hears them. */}
              {stacked && row.figure !== undefined ? figure(row.figure, row.total) : null}
              {detailsOf(row).map((detail) => (
                <Text key={detail.label} textStyle="body.sm" color="secondary" tabular>
                  {`${detail.label}: ${detail.figure}`}
                </Text>
              ))}
              {row.note ? (
                // Tabular too: a note can be a share ("30%"), as web's numeric table cell.
                <Text textStyle="body.sm" color="secondary" tabular>
                  {row.note}
                </Text>
              ) : null}
            </View>
            {stacked || row.figure === undefined ? null : figure(row.figure, row.total)}
          </View>
        ))}
      </Card>
    </View>
  );
}

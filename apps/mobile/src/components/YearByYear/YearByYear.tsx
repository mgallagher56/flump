import { ESTIMATE_MISSING_PROMPT } from "@flump/copy/selfAssessment";
import {
  YEAR_BY_YEAR,
  YEAR_BY_YEAR_GROUPS,
  yearByYearCell,
  yearByYearNotes,
} from "@flump/copy/taxYearTools";
import type { YearByYearCell } from "@flump/copy/taxYearTools";
import type { TaxCalculationResult } from "@flump/finance-engine/self-assessment";
import { useMemo, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { FormField } from "../FormField/FormField";
import { formatWholePounds, spokenPounds } from "../Money/Money";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { createStyles } from "./YearByYear.styles";

export interface YearByYearProps {
  /** Every tax year on offer, oldest first. */
  years: ReadonlyArray<string>;
  /** The year the page shows. */
  selectedYear: string;
  results: Readonly<Partial<Record<string, TaxCalculationResult>>>;
  /** Years with no estimate because their rates are not published, each with its reason. */
  refusedYears: Readonly<Partial<Record<string, string>>>;
  /** False when no salary is saved, so its line offers to add one. */
  salaryKnown: boolean;
  onAddSalary: () => void;
  /** Defaults to "year-by-year". */
  testID?: string;
}

const ALL = "all";
const SECTIONS = [
  { value: ALL, label: YEAR_BY_YEAR.allSections },
  ...YEAR_BY_YEAR_GROUPS.map((g) => ({ value: g.heading, label: g.heading })),
];

/** From this width a line holds five years; under it, three. */
const ROOMY = 560;

/** How many years sit side by side, the same for every line so they stand in columns. */
function columnsFor(years: number, width: number, largeText: boolean): number {
  if (largeText) {
    return 1;
  }
  const most = width >= ROOMY ? 5 : 3;
  // Four in three columns would leave one alone.
  return years === 4 && most === 3 ? 2 : Math.min(years, most);
}

const inWords = (cell: YearByYearCell, amount: (value: number) => string) =>
  cell.kind === "amount"
    ? amount(cell.value)
    : cell.kind === "notAvailable"
      ? YEAR_BY_YEAR.notAvailable
      : YEAR_BY_YEAR.notSet;

/**
 * Web's "Year by year": the main lines of the estimate for every tax year. The website's table
 * needs a wide page, so here each line keeps its years together under it, wrapping, with the year
 * the page shows tinted. A line is read as one item, its years in order.
 */
export function YearByYear({
  years,
  selectedYear,
  results,
  refusedYears,
  salaryKnown,
  onAddSalary,
  testID = "year-by-year",
}: YearByYearProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const columns = columnsFor(years.length, useWindowDimensions().width, useLargeText());
  const [section, setSection] = useState(ALL);
  const groups = YEAR_BY_YEAR_GROUPS.filter((g) => section === ALL || g.heading === section);
  return (
    <View style={styles.base} testID={testID}>
      <Text textStyle="body.sm" color="secondary">
        {YEAR_BY_YEAR.descriptionPhone}
      </Text>
      <FormField label={YEAR_BY_YEAR.section}>
        <SelectField
          label={YEAR_BY_YEAR.section}
          options={SECTIONS}
          value={section}
          onChange={setSection}
          testID={`${testID}-section`}
        />
      </FormField>
      {groups.map((group) => {
        const lines = group.lines.map((line) => ({
          ...line,
          cells: years.map((year) => ({
            year,
            cell: yearByYearCell(line, {
              result: results[year],
              refused: refusedYears[year] !== undefined,
              salaryKnown,
            }),
          })),
        }));
        return (
          <View key={group.heading} style={styles.group}>
            <Text accessibilityRole="header" textStyle="heading.sm">
              {group.heading}
            </Text>
            <Card padding="none">
              {lines.map((line, i) => (
                <View
                  key={line.label}
                  accessible
                  accessibilityLabel={[
                    line.label,
                    ...line.cells.map(
                      ({ year, cell }) => `${year}, ${inWords(cell, spokenPounds)}`,
                    ),
                  ].join(". ")}
                  style={[styles.line, i > 0 ? styles.divided : null]}
                  testID={`${testID}-${line.field}`}
                >
                  <Text textStyle={line.total ? "label.md" : "body.md"}>{line.label}</Text>
                  <View style={styles.years}>
                    {line.cells.map(({ year, cell }) => (
                      <View
                        key={year}
                        style={[
                          styles.year,
                          { width: `${100 / columns}%` },
                          year === selectedYear ? styles.selected : null,
                        ]}
                        testID={`${testID}-${line.field}-${year}`}
                      >
                        <Text textStyle="body.sm" color="secondary" tabular>
                          {year}
                        </Text>
                        <Text textStyle={line.total ? "label.md" : "body.md"} tabular>
                          {inWords(cell, formatWholePounds)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </Card>
            {lines.some((l) => l.cells.some(({ cell }) => cell.kind === "salaryNotSet")) ? (
              <Button
                label={ESTIMATE_MISSING_PROMPT.annualSalary.actionLabel}
                variant="link"
                size="sm"
                style={styles.action}
                testID={`${testID}-add-salary`}
                onPress={onAddSalary}
              />
            ) : null}
          </View>
        );
      })}
      {yearByYearNotes(years, refusedYears).map((note) => (
        <Text key={note} textStyle="body.sm" color="secondary" testID={`${testID}-note`}>
          {note}
        </Text>
      ))}
    </View>
  );
}

import { ASSUMPTIONS } from "@flump/copy/retirement";
import type { RetirementDrawer } from "@flump/finance-engine/retirement";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DataList } from "../DataList/DataList";
import { createStyles } from "./RetirementYearList.styles";

export interface RetirementYearListProps {
  /** The engine's drawer: the three cases and the year by year rows, already in words. */
  drawer: Pick<RetirementDrawer, "caseIncomeHeading" | "caseRows" | "taxed" | "yearRows">;
  /** Defaults to "retirement-year-list". */
  testID?: string;
}

/** As web's table: the rest of the years wait behind "Show all 33 years". */
const VISIBLE_YEARS = 8;

/**
 * Web's two tables in "Assumptions, pots and year by year" (E12 S21, ruling 4) on a phone: each
 * growth case as one block (its income and its pots at retirement), then one block per age with
 * web's column names as label and figure pairs. The tax columns are left out when income tax is
 * refused, as web's. A fixed order (lower, middle, higher; age order): no sorting on a phone.
 */
export function RetirementYearList({
  drawer,
  testID = "retirement-year-list",
}: RetirementYearListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [showAll, setShowAll] = useState(false);
  const years = showAll ? drawer.yearRows : drawer.yearRows.slice(0, VISIBLE_YEARS);
  return (
    <View style={styles.base} testID={testID}>
      {drawer.caseRows.map((row) => (
        <DataList
          key={row.growthCase}
          caption={`${ASSUMPTIONS.caseColumn} ${row.label}`}
          rows={[
            { id: "income", label: drawer.caseIncomeHeading, figure: row.income },
            { id: "pot", label: ASSUMPTIONS.potsColumn, figure: row.pot },
          ]}
          testID={`${testID}-case-${row.growthCase}`}
        />
      ))}
      {years.map((row) => (
        <DataList
          key={row.age}
          caption={`${ASSUMPTIONS.ageColumn} ${row.age}`}
          rows={[
            { id: "before-tax", label: ASSUMPTIONS.beforeTax, figure: row.beforeTax },
            ...(drawer.taxed
              ? [
                  { id: "tax", label: ASSUMPTIONS.incomeTax, figure: row.tax },
                  { id: "after-tax", label: ASSUMPTIONS.afterTax, figure: row.afterTax },
                ]
              : []),
            { id: "housing", label: ASSUMPTIONS.housing, figure: row.housing },
            { id: "after-housing", label: ASSUMPTIONS.afterHousing, figure: row.afterHousing },
          ]}
          testID={`${testID}-age-${row.age}`}
        />
      ))}
      {drawer.yearRows.length > VISIBLE_YEARS ? (
        <Button
          label={
            showAll ? ASSUMPTIONS.showFewerYears : ASSUMPTIONS.showAllYears(drawer.yearRows.length)
          }
          variant="secondary"
          size="sm"
          testID={`${testID}-toggle`}
          onPress={() => setShowAll((was) => !was)}
        />
      ) : null}
    </View>
  );
}

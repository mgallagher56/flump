import { pensionPaymentLines } from "@flump/copy/pensionPayments";
import {
  ALLOWANCE_IGNORES_BROUGHT_FORWARD,
  carriedForwardLine,
  rentalShareLine,
  repaymentLine,
  roundingLine,
  savedSalaryLine,
  taperSentence,
  WORKING_LABEL,
  WORKINGS,
  workingsTitle,
} from "@flump/copy/selfAssessment";
import type {
  RentalShareLine,
  SelfAssessmentWorkings,
} from "@flump/finance-engine/self-assessment";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { DataList } from "../DataList/DataList";
import { formatWholePounds, spokenPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./TaxWorkings.styles";

export interface TaxWorkingsProps {
  taxYear: string;
  /** The engine's workings (`selfAssessmentWorkings`); null while the estimate is unknown. */
  workings: SelfAssessmentWorkings | null;
  /** The share each rental property gives the year's rental records, read from Accounts. */
  shareLines?: ReadonlyArray<RentalShareLine>;
  /** The saved salary the estimate reads, or null when none is saved. */
  savedSalary: number | null;
  /** Opens the Pay tab's pay details (decision 4). Left out where nothing can be saved. */
  onEditSalary?: () => void;
  /** Defaults to "tax-workings". */
  testID?: string;
}

/**
 * "How the estimate is worked out", as web's `TaxReservePanel`, read-only: the saved salary the
 * estimate reads with a way to change it in the Pay tab's pay details (decision 4: web's unsaved
 * salary field is not carried), then the engine's workings line by line in whole pounds and web's
 * notes under them (the rounding, the repayment, Class 4, each rental share, the property allowance, mortgage
 * interest carried forward and the Personal Allowance taper). Every amount is the engine's. The
 * Self Assessment page shows it in a sheet, one card under the other, as web's dialog.
 */
export function TaxWorkings({
  taxYear,
  workings,
  shareLines = [],
  savedSalary,
  onEditSalary,
  testID = "tax-workings",
}: TaxWorkingsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const taper = taperSentence(workings?.taper ?? null);
  const notes: Array<{ key: string; text: string }> = [];
  if (workings) {
    if (workings.rounding !== null) {
      notes.push({
        key: "rounding",
        text: roundingLine(workings.rounding.linesTotal, workings.rounding.shown),
      });
    }
    if (workings.repayment !== null) {
      notes.push({
        key: "repayment",
        text: repaymentLine(workings.repayment, workings.repaymentFrom),
      });
    }
    if (workings.pension) {
      for (const [i, text] of pensionPaymentLines(workings.pension).entries()) {
        notes.push({ key: `pension-${i}`, text });
      }
    }
    if (workings.class4Note) {
      notes.push({ key: "class4", text: workings.class4Note });
    }
    for (const share of shareLines) {
      notes.push({
        key: `share-${share.accountId}`,
        text: rentalShareLine(share.name, share.sharePercent),
      });
    }
    if (workings.allowanceIgnoresBroughtForward) {
      notes.push({ key: "allowance", text: ALLOWANCE_IGNORES_BROUGHT_FORWARD });
    }
    if (workings.financeCostsCarriedForward !== null) {
      notes.push({
        key: "carried-forward",
        text: carriedForwardLine(workings.financeCostsCarriedForward),
      });
    }
    if (taper) {
      notes.push({ key: "taper", text: taper });
    }
  }
  return (
    <View style={styles.base} testID={testID}>
      <View testID={`${testID}-figures`}>
        <Card padding="lg">
          <View style={styles.body}>
            <Text accessibilityRole="header" textStyle="heading.sm">
              {WORKINGS.figuresTitle}
            </Text>
            <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-salary`}>
              {savedSalaryLine(savedSalary)}
            </Text>
            {onEditSalary ? (
              <Button
                label={WORKINGS.editSalary}
                variant="link"
                size="sm"
                accessibilityRole="link"
                style={styles.link}
                testID={`${testID}-edit-salary`}
                onPress={onEditSalary}
              />
            ) : null}
          </View>
        </Card>
      </View>
      {workings ? (
        <View testID={`${testID}-lines`}>
          <Card padding="lg">
            <View style={styles.body}>
              <Text accessibilityRole="header" textStyle="heading.sm">
                {workingsTitle(taxYear)}
              </Text>
              <DataList
                rows={workings.rows.map((row) => ({
                  id: row.key,
                  label: WORKING_LABEL[row.key],
                  figure: row.amount === null ? WORKINGS.notSet : formatWholePounds(row.amount),
                  spoken: row.amount === null ? WORKINGS.notSet : spokenPounds(row.amount),
                }))}
                testID={`${testID}-rows`}
              />
              {notes.map((note) => (
                <Text
                  key={note.key}
                  textStyle="body.sm"
                  color="secondary"
                  tabular
                  testID={`${testID}-note-${note.key}`}
                >
                  {note.text}
                </Text>
              ))}
            </View>
          </Card>
        </View>
      ) : null}
    </View>
  );
}

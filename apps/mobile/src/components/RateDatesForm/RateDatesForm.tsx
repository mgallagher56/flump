import {
  RATE_DATES,
  RATE_PERIOD_ERRORS,
  rateDatesIntro,
  rateDatesTitle,
  rateFrom,
  rateName,
  rateUntil,
  removeRate,
} from "@flump/copy/calculatedFigures";
import { ratePeriodsFromDrafts } from "@flump/finance-engine/self-assessment";
import type {
  MortgageRatePeriod,
  RateDatesTarget,
  RatePeriodDraft,
} from "@flump/finance-engine/self-assessment";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { PercentInput } from "../PercentInput/PercentInput";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { createStyles } from "./RateDatesForm.styles";

export interface RateDatesFormProps {
  target: RateDatesTarget;
  taxYear: string;
  saving?: boolean;
  error?: string | null;
  offline?: boolean;
  onSave: (periods: Array<MortgageRatePeriod>) => void;
  onCancel: () => void;
  testID?: string;
}

interface Row {
  key: number;
  saved: RatePeriodDraft;
  typed: RatePeriodDraft;
  rateUnreadable?: boolean;
}

const BLANK: RatePeriodDraft = { ratePct: null, startDate: "", endDate: "" };

const typedDate = ({ iso, blank }: { iso: string | null; blank: boolean }) =>
  blank ? "" : (iso ?? "unfinished");

/**
 * Web's `RatePeriodsDialog`: a buy-to-let mortgage's rates and the dates of each, so the interest
 * estimate follows a rate change during the year. The rows are saved together on the mortgage.
 */
export function RateDatesForm({
  target,
  taxYear,
  saving = false,
  error = null,
  offline = false,
  onSave,
  onCancel,
  testID = "rate-dates",
}: RateDatesFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [rows, setRows] = useState<Array<Row>>(() =>
    (target.ratePeriods.length > 0 ? target.ratePeriods : [BLANK]).map((saved, key) => ({
      key,
      saved,
      typed: saved,
    })),
  );
  const markEdited = useMarkSheetEdited();
  const [problem, setProblem] = useState<string | null>(null);
  const change = (next: (all: Array<Row>) => Array<Row>) => {
    markEdited();
    setProblem(null);
    setRows(next);
  };
  const type = (
    key: number,
    typed: Partial<RatePeriodDraft>,
    also: Pick<Row, "rateUnreadable"> = {},
  ) =>
    change((all) =>
      all.map((row) =>
        row.key === key ? { ...row, ...also, typed: { ...row.typed, ...typed } } : row,
      ),
    );
  const save = () => {
    if (saving || offline) {
      return;
    }
    const result = ratePeriodsFromDrafts(
      rows.map(({ typed, rateUnreadable }) =>
        rateUnreadable ? { ...typed, ratePct: Number.NaN } : typed,
      ),
    );
    if ("problem" in result) {
      setProblem(RATE_PERIOD_ERRORS[result.problem]);
      return;
    }
    onSave(result.periods);
  };
  const alert = problem ?? error;
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {rateDatesTitle(target.accountName)}
      </Text>
      <Text color="secondary" tabular>
        {rateDatesIntro(target.accountRatePct, taxYear)}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {rows.map(({ key, saved, typed }, i) => {
        const n = i + 1;
        return (
          <Card key={key} padding="md" testID={`${testID}-row-${n}`}>
            <View style={styles.row}>
              <FormField label={rateName(n)}>
                <PercentInput
                  accessibilityLabel={rateName(n)}
                  value={typed.ratePct}
                  onValueChange={(ratePct, text) =>
                    type(
                      key,
                      { ratePct },
                      { rateUnreadable: ratePct === null && text.trim() !== "" },
                    )
                  }
                  editable={!saving}
                  testID={`${testID}-rate-${n}`}
                />
              </FormField>
              <FormField label={rateFrom(n)}>
                <DateField
                  label={rateFrom(n)}
                  value={saved.startDate}
                  onValueChange={(next) => type(key, { startDate: typedDate(next) })}
                  editable={!saving}
                  testID={`${testID}-from-${n}`}
                />
              </FormField>
              <FormField label={rateUntil(n)}>
                <DateField
                  label={rateUntil(n)}
                  value={saved.endDate}
                  onValueChange={(next) => type(key, { endDate: typedDate(next) })}
                  editable={!saving}
                  testID={`${testID}-until-${n}`}
                />
              </FormField>
              <Button
                label={removeRate(n)}
                variant="dangerSubtle"
                size="sm"
                disabled={saving}
                style={styles.start}
                testID={`${testID}-remove-${n}`}
                onPress={() => change((all) => all.filter((row) => row.key !== key))}
              />
            </View>
          </Card>
        );
      })}
      <Button
        label={RATE_DATES.add}
        variant="outline"
        size="sm"
        disabled={saving}
        style={styles.start}
        testID={`${testID}-add`}
        onPress={() =>
          change((all) => [
            ...all,
            { key: Math.max(-1, ...all.map((row) => row.key)) + 1, saved: BLANK, typed: BLANK },
          ])
        }
      />
      {alert ? <InlineAlert message={alert} testID={`${testID}-error`} /> : null}
      <View style={styles.actions}>
        <Button
          label={RATE_DATES.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={save}
        />
        <Button
          label={RATE_DATES.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

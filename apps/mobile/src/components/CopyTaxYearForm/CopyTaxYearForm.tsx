import {
  FREQUENCY_OPTIONS,
  RECORD_FORM,
  RECORD_GROUP_LABEL,
  RECORD_TYPE,
} from "@flump/copy/selfAssessment";
import {
  amountIn,
  COPY_CHANGES,
  COPY_SOURCE_OPTIONS,
  COPY_TAX_YEAR,
  copyRecordName,
  endEarlierRecords,
  newAmountFor,
  newNameFor,
  nothingToCopy,
  selectedToCopy,
} from "@flump/copy/taxYearTools";
import {
  copiedAmountAt,
  copyTaxYearCandidates,
  copyTaxYearOptions,
  copyTaxYearRequest,
  copyTaxYearRows,
  getPreviousTaxYear,
  recordGroup,
} from "@flump/finance-engine/self-assessment";
import type {
  CopyTaxYearRequest,
  CopyTaxYearRow,
  TaxRecordFields,
  TaxSource,
} from "@flump/finance-engine/self-assessment";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { formatPounds } from "../Money/Money";
import { SelectField } from "../SelectField/SelectField";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./CopyTaxYearForm.styles";

export interface CopyTaxYearFormProps {
  records: ReadonlyArray<TaxRecordFields>;
  years: ReadonlyArray<string>;
  currentTaxYear: string;
  taxYear: string;
  saving?: boolean;
  error?: string | null;
  offline?: boolean;
  onCopy: (
    request: CopyTaxYearRequest,
    targetYear: string,
    choice: { from: ReadonlyArray<string>; endEarlier: boolean },
  ) => void;
  onCancel: () => void;
  testID?: string;
}

type Row = Omit<CopyTaxYearRow, "amount"> & { amount: number | null };

const rowProblem = (row: Row): "name" | "amount" | null =>
  !row.selected
    ? null
    : row.name.trim() === ""
      ? "name"
      : row.amount === null || row.amount <= 0
        ? "amount"
        : null;

const PROBLEM = { name: RECORD_FORM.nameMissing, amount: RECORD_FORM.amountMissing } as const;

/**
 * Web's "Copy records from another tax year": the two years, which records, a change to every
 * amount at once, and a card for each record with its new name and amount. The website's table needs
 * a wide page. Salary records and records with no listed category are left out, and it says so.
 */
export function CopyTaxYearForm({
  records,
  years,
  currentTaxYear,
  taxYear,
  saving = false,
  error = null,
  offline = false,
  onCopy,
  onCancel,
  testID = "copy-tax-year",
}: CopyTaxYearFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [sourceYear, setSourceYear] = useState(() => getPreviousTaxYear(taxYear));
  const [targetYear, setTargetYear] = useState(taxYear);
  const [source, setSource] = useState<TaxSource | "all">("all");
  const [regularOnly, setRegularOnly] = useState(true);
  const [endTicked, setEndTicked] = useState(true);
  const copiesForward = targetYear > sourceYear;
  const endEarlier = copiesForward && endTicked;
  const [edits, setEdits] = useState<Readonly<Record<string, Row>>>({});
  const [tried, setTried] = useState(false);

  const candidates = useMemo(
    () => copyTaxYearCandidates(records, { sourceYear, targetYear, source, regularOnly }),
    [records, sourceYear, targetYear, source, regularOnly],
  );
  const starting = useMemo(
    () => copyTaxYearRows(candidates.records, sourceYear, targetYear),
    [candidates.records, sourceYear, targetYear],
  );
  const offered = candidates.records.flatMap((record) => {
    const row: Row | undefined = edits[record.id] ?? starting[record.id];
    return row ? [{ record, row, problem: rowProblem(row) }] : [];
  });
  const selected = offered.filter(({ row }) => row.selected);
  const allSelected = offered.length > 0 && selected.length === offered.length;
  const firstProblem = offered.find(({ problem }) => problem !== null);

  const startAgain = () => {
    setEdits({});
    setTried(false);
  };
  const markEdited = useMarkSheetEdited();
  const setRows = (changed: ReadonlyArray<readonly [string, Row]>) => {
    markEdited();
    setTried(false);
    setEdits((all) => ({ ...all, ...Object.fromEntries(changed) }));
  };
  const copy = () => {
    if (saving || offline) {
      return;
    }
    const rows: Record<string, CopyTaxYearRow> = {};
    for (const { record, row } of selected) {
      if (row.amount !== null) {
        rows[record.id] = { selected: true, name: row.name.trim(), amount: row.amount };
      }
    }
    if (selected.length === 0 || firstProblem) {
      setTried(true);
      return;
    }
    onCopy(
      copyTaxYearRequest({ records: candidates.records, rows, sourceYear, targetYear, endEarlier }),
      targetYear,
      { from: selected.map(({ record }) => record.id), endEarlier },
    );
  };
  const alert = !tried
    ? error
    : firstProblem?.problem
      ? `${firstProblem.record.name}: ${PROBLEM[firstProblem.problem]}`
      : COPY_TAX_YEAR.nothingChosen;

  const yearOptions = copyTaxYearOptions({
    years,
    records,
    currentTaxYear,
    chosen: [sourceYear, targetYear],
  }).map((year) => ({ value: year, label: year }));

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {COPY_TAX_YEAR.title}
      </Text>
      <Text color="secondary">{COPY_TAX_YEAR.description}</Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      <View style={styles.pair}>
        <View style={styles.half}>
          <FormField label={COPY_TAX_YEAR.from}>
            <SelectField
              label={COPY_TAX_YEAR.from}
              options={yearOptions}
              value={sourceYear}
              onChange={(year) => {
                setSourceYear(year);
                startAgain();
              }}
              editable={!saving}
              testID={`${testID}-from`}
            />
          </FormField>
        </View>
        <View style={styles.half}>
          <FormField label={COPY_TAX_YEAR.to}>
            <SelectField
              label={COPY_TAX_YEAR.to}
              options={yearOptions}
              value={targetYear}
              onChange={(year) => {
                setTargetYear(year);
                startAgain();
              }}
              editable={!saving}
              testID={`${testID}-to`}
            />
          </FormField>
        </View>
      </View>
      <FormField label={COPY_TAX_YEAR.source}>
        <SelectField
          label={COPY_TAX_YEAR.source}
          options={COPY_SOURCE_OPTIONS}
          value={source}
          onChange={(next) => {
            setSource(next);
            startAgain();
          }}
          editable={!saving}
          testID={`${testID}-source`}
        />
      </FormField>
      <Switch
        label={COPY_TAX_YEAR.regularOnly}
        hint={COPY_TAX_YEAR.regularOnlyHint}
        value={regularOnly}
        onValueChange={(next) => {
          setRegularOnly(next);
          startAgain();
        }}
        disabled={saving}
        testID={`${testID}-regular`}
      />
      {copiesForward ? (
        <TickBox
          label={endEarlierRecords(targetYear)}
          checked={endTicked}
          onChange={setEndTicked}
          disabled={saving}
          testID={`${testID}-end-earlier`}
        />
      ) : null}
      <Text accessibilityRole="header" textStyle="heading.sm">
        {COPY_TAX_YEAR.records}
      </Text>
      {offered.length === 0 ? (
        <Text color="secondary" testID={`${testID}-none`}>
          {nothingToCopy(sourceYear)}
        </Text>
      ) : (
        <>
          <View style={styles.changes}>
            <Text textStyle="body.sm" color="secondary">
              {COPY_TAX_YEAR.changeBy}
            </Text>
            <View style={styles.buttons}>
              {COPY_CHANGES.map(({ pct, label }) => (
                <Button
                  key={pct}
                  label={label}
                  accessibilityLabel={`${COPY_TAX_YEAR.changeBy} ${label}`}
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  testID={`${testID}-change-${pct}`}
                  onPress={() =>
                    setRows(
                      selected.map(({ record, row }) => [
                        record.id,
                        { ...row, amount: copiedAmountAt(record, pct) },
                      ]),
                    )
                  }
                />
              ))}
            </View>
          </View>
          <TickBox
            label={COPY_TAX_YEAR.selectAll}
            checked={allSelected}
            disabled={saving}
            onChange={(on) =>
              setRows(offered.map(({ record, row }) => [record.id, { ...row, selected: on }]))
            }
            testID={`${testID}-all`}
          />
          {offered.map(({ record, row, problem }) => {
            const how = FREQUENCY_OPTIONS.find((o) => o.value === record.frequency)?.label;
            const change = (next: Partial<Row>) => setRows([[record.id, { ...row, ...next }]]);
            return (
              <Card key={record.id} padding="md" testID={`${testID}-row-${record.id}`}>
                <View style={styles.row}>
                  <TickBox
                    label={record.name}
                    accessibilityLabel={copyRecordName(record.name)}
                    hint={[RECORD_GROUP_LABEL[recordGroup(record)], RECORD_TYPE[record.type], how]
                      .filter(Boolean)
                      .join(", ")}
                    checked={row.selected}
                    disabled={saving}
                    onChange={(on) => change({ selected: on })}
                    testID={`${testID}-tick-${record.id}`}
                  />
                  <Text textStyle="body.sm" color="secondary" tabular>
                    {`${amountIn(sourceYear)}: ${formatPounds(Number(record.amount) || 0, 2)}`}
                  </Text>
                  {row.selected ? (
                    <>
                      <FormField
                        label={RECORD_FORM.name}
                        error={tried && problem === "name" ? PROBLEM.name : null}
                      >
                        <TextField
                          value={row.name}
                          onChangeText={(name) => change({ name })}
                          accessibilityLabel={newNameFor(record.name)}
                          autoComplete="off"
                          editable={!saving}
                          testID={`${testID}-name-${record.id}`}
                        />
                      </FormField>
                      <FormField
                        label={amountIn(targetYear)}
                        error={tried && problem === "amount" ? PROBLEM.amount : null}
                      >
                        <CurrencyInput
                          value={row.amount}
                          onValueChange={(amount) => change({ amount })}
                          accessibilityLabel={newAmountFor(record.name)}
                          editable={!saving}
                          testID={`${testID}-amount-${record.id}`}
                        />
                      </FormField>
                    </>
                  ) : null}
                </View>
              </Card>
            );
          })}
        </>
      )}
      {candidates.skippedSalaryCount > 0 ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-salary-skipped`}>
          {COPY_TAX_YEAR.salarySkipped}
        </Text>
      ) : null}
      {candidates.skippedUnlistedCount > 0 ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-unlisted-skipped`}>
          {COPY_TAX_YEAR.unlistedSkipped}
        </Text>
      ) : null}
      <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-count`}>
        {selectedToCopy(selected.length, offered.length, targetYear)}
      </Text>
      {alert ? <InlineAlert message={alert} testID={`${testID}-error`} /> : null}
      <View style={styles.actions}>
        <Button
          label={COPY_TAX_YEAR.copy}
          pending={saving}
          disabled={offline}
          testID={`${testID}-copy`}
          onPress={copy}
        />
        <Button
          label={COPY_TAX_YEAR.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  balancesForMonth,
  EARLIER_MONTHS,
  earlierMonthField,
  keptMonthText,
  monthHasBalancesText,
  nothingRecordedText,
  readyToSaveText,
  savedMonthText,
  savedFigureText,
  statusText,
} from "@flump/copy/earlierMonths";
import {
  addCheckInMonths,
  buildCheckInRows,
  buildSnapshotPayload,
  earlierMonthChoices,
  latestUnrecordedMonth,
  monthAfterSave,
  pickEarlierMonth,
  userRecordedMonths,
} from "@flump/finance-engine/check-in";
import type { CheckInRow } from "@flump/finance-engine/check-in";
import { useMemo, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { MONTH_NAMES } from "../../copy/payoffGoal";
import type { EarlierMonthResult, EarlierMonthSave } from "../../data/earlierMonths";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import type { EarlierMonthInputs } from "../../features/accounts/useAccountsData";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Money } from "../Money/Money";
import { SelectField } from "../SelectField/SelectField";
import { SheetEditContext } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { createStyles } from "./EarlierMonthForm.styles";

export interface EarlierMonthFormProps {
  inputs: EarlierMonthInputs;
  offline?: boolean;
  savesLater?: boolean;
  onSave: (save: EarlierMonthSave) => Promise<EarlierMonthResult>;
  onSaving?: (saving: boolean) => void;
  /** A month was saved and the form moved on; `clean` when nothing else typed is left unsaved. */
  onSaved?: (clean: boolean) => void;
  onCancel: () => void;
  testID?: string;
}

interface Typed {
  value: number | null;
  text: string;
}

interface Draft {
  typed: Readonly<Record<string, Typed>>;
  /** The saved figures it was typed over; the latest ones once a save was refused. */
  read: EarlierMonthInputs | null;
}

type Drafts = Readonly<Record<string, Draft>>;

const without = (drafts: Drafts, month: string): Drafts =>
  Object.fromEntries(Object.entries(drafts).filter(([key]) => key !== month));

type Alert = "nothingEntered" | "fixFields" | { failed: string };

const notAnEdit = () => undefined;

const savedText = (month: string, shown: string, kept: boolean) =>
  kept ? keptMonthText(OFFLINE_EDITS.kept, month, shown) : savedMonthText(month, shown);

export function EarlierMonthForm({
  inputs,
  offline = false,
  savesLater = false,
  onSave,
  onSaving,
  onSaved,
  onCancel,
  testID = "earlier-month",
}: EarlierMonthFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { month: currentMonth } = inputs;
  const recorded = useMemo(
    () => userRecordedMonths(inputs.accounts, inputs.details, currentMonth),
    [inputs, currentMonth],
  );
  const [month, setMonth] = useState(() =>
    latestUnrecordedMonth(recorded, addCheckInMonths(currentMonth, -1)),
  );
  const [drafts, setDrafts] = useState<Drafts>({});
  const draft = drafts[month];
  const { accounts, details, basis } = draft?.read ?? inputs;
  const rows = useMemo(
    () => buildCheckInRows(accounts, details, month, currentMonth, basis),
    [accounts, details, month, currentMonth, basis],
  );
  const [lastSaved, setLastSaved] = useState<{
    month: string;
    forward: boolean;
    kept: boolean;
  } | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [alert, setAlert] = useState<Alert | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  const typed = draft?.typed ?? {};
  const manual = rows.filter((row) => !row.isConnected);
  const valueOf = (row: CheckInRow) => {
    const figure = typed[row.accountId];
    return figure ? figure.value : row.prefill;
  };
  const problemOf = (row: CheckInRow) => {
    const figure = typed[row.accountId];
    return figure ? amountProblem(figure.value, figure.text) : null;
  };
  const values = Object.fromEntries(manual.map((row) => [row.accountId, valueOf(row)]));
  const { payload, saved } = buildSnapshotPayload(rows, values, { isCurrentMonth: false });
  const choices = earlierMonthChoices(month, currentMonth);

  const pick = (year: string, monthPart: string) => {
    const next = pickEarlierMonth(`${year}-${monthPart}`, currentMonth);
    if (next === month) {
      return;
    }
    const readable = Object.entries(typed).filter(
      ([, figure]) => amountProblem(figure.value, figure.text) === null,
    );
    setDrafts((all) =>
      draft && readable.length > 0
        ? { ...all, [month]: { ...draft, typed: Object.fromEntries(readable) } }
        : without(all, month),
    );
    setMonth(next);
    setAlert(null);
    setJustSaved(false);
    if (recorded.has(next)) {
      AccessibilityInfo.announceForAccessibility(monthHasBalancesText(next));
    }
  };

  const type = (row: CheckInRow, value: number | null, text: string) => {
    setDrafts((all) => {
      const before = all[month] ?? { typed: {}, read: null };
      return {
        ...all,
        [month]: {
          ...before,
          read: before.read ?? inputs,
          typed: { ...before.typed, [row.accountId]: { value, text } },
        },
      };
    });
    setAlert(null);
  };

  const moveOn = (kept: boolean) => {
    const next = monthAfterSave(month, lastSaved, currentMonth);
    const rest = without(drafts, month);
    setDrafts(rest);
    setLastSaved({ month, forward: next.forward, kept });
    setJustSaved(true);
    setMonth(next.month);
    AccessibilityInfo.announceForAccessibility(savedText(month, next.month, kept));
    onSaved?.(Object.keys(rest).length === 0);
  };

  const save = async () => {
    if (inFlight.current || offline) {
      return;
    }
    if (manual.some((row) => problemOf(row))) {
      setAlert("fixFields");
      return;
    }
    if (saved === 0) {
      setAlert("nothingEntered");
      return;
    }
    inFlight.current = true;
    setSaving(true);
    onSaving?.(true);
    setAlert(null);
    const result = await onSave({ month, payload, rows: manual, details });
    inFlight.current = false;
    setSaving(false);
    onSaving?.(false);
    if (result.status === "failed") {
      if (result.changed && draft) {
        setDrafts((all) => ({ ...all, [month]: { ...draft, read: null } }));
      }
      setAlert({ failed: result.message });
    } else {
      moveOn(result.status === "kept");
    }
  };

  const status = (row: CheckInRow) => {
    const line =
      row.earlierValue !== null && row.lastRecordedMonth !== null
        ? nothingRecordedText(month, row.earlierValue, row.lastRecordedMonth)
        : statusText(row.status, month, row.lastRecordedMonth, currentMonth);
    const typedOver =
      row.status === "recorded" && row.prefill !== null && valueOf(row) !== row.prefill
        ? savedFigureText(row.prefill)
        : "";
    return row.outsideNetWorth && !row.isConnected
      ? `${line}${typedOver}. ${EARLIER_MONTHS.outsideNetWorth}`
      : `${line}${typedOver}`;
  };
  const alertMessage =
    alert === null
      ? null
      : alert === "nothingEntered"
        ? EARLIER_MONTHS.nothingEntered
        : alert === "fixFields"
          ? FIX_FIELDS
          : alert.failed;

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {EARLIER_MONTHS.title}
      </Text>
      <Text color="secondary">{EARLIER_MONTHS.description}</Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}
      <View style={styles.group}>
        <Text color="secondary">{EARLIER_MONTHS.monthToRecord}</Text>
        <SheetEditContext.Provider value={notAnEdit}>
          <FormField label={EARLIER_MONTHS.month}>
            <SelectField
              label={EARLIER_MONTHS.month}
              options={choices.months.map((value) => ({
                value,
                label: MONTH_NAMES[Number(value) - 1] ?? value,
              }))}
              value={month.slice(5)}
              editable={!saving}
              onChange={(next) => pick(month.slice(0, 4), next)}
              testID={`${testID}-month`}
            />
          </FormField>
          <FormField label={EARLIER_MONTHS.year}>
            <SelectField
              label={EARLIER_MONTHS.year}
              options={choices.years.map((value) => ({ value, label: value }))}
              value={month.slice(0, 4)}
              editable={!saving}
              onChange={(next) => pick(next, month.slice(5))}
              testID={`${testID}-year`}
            />
          </FormField>
        </SheetEditContext.Provider>
        {justSaved && lastSaved ? (
          <Text color="secondary" testID={`${testID}-saved`}>
            {savedText(lastSaved.month, month, lastSaved.kept)}
          </Text>
        ) : null}
        {recorded.has(month) ? (
          <Text color="secondary" testID={`${testID}-recorded`}>
            {monthHasBalancesText(month)}
          </Text>
        ) : null}
      </View>
      {rows.length === 0 ? (
        <Text color="secondary">{EARLIER_MONTHS.noAccounts}</Text>
      ) : (
        <Text accessibilityRole="header" textStyle="heading.sm">
          {balancesForMonth(month)}
        </Text>
      )}
      {rows.map((row) => {
        if (row.isConnected) {
          return (
            <View key={row.accountId} testID={`${testID}-connected-${row.accountId}`}>
              <Text textStyle="label.md">{row.name}</Text>
              <Money value={row.prefill} fractionDigits={2} />
              <Text textStyle="body.sm" color="secondary">
                {status(row)}
              </Text>
            </View>
          );
        }
        const problem = alert === "fixFields" ? problemOf(row) : null;
        return (
          <FormField
            key={`${month}-${row.accountId}`}
            label={row.name}
            hint={status(row)}
            error={problem && amountProblemMessage(problem, row.isLiability)}
          >
            <CurrencyInput
              value={valueOf(row)}
              allowNegative={!row.isLiability}
              onValueChange={(value, text) => type(row, value, text)}
              accessibilityLabel={earlierMonthField(row.name, row.isLiability)}
              editable={!saving}
              testID={`${testID}-value-${row.accountId}`}
            />
          </FormField>
        );
      })}
      {manual.length > 0 ? (
        <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-ready`}>
          {readyToSaveText(saved, manual.length)}
        </Text>
      ) : null}
      {alertMessage ? <InlineAlert message={alertMessage} testID={`${testID}-alert`} /> : null}
      <View style={styles.actions}>
        <Button
          label={EARLIER_MONTHS.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={() => void save()}
        />
        <Button
          label={lastSaved ? EARLIER_MONTHS.done : EARLIER_MONTHS.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

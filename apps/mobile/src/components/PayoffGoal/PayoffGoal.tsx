import { saveFailedMessage } from "@flump/copy/accountForms";
import type { PayoffGoalMonth } from "@flump/finance-engine/debt";
import { useMemo, useRef, useState } from "react";
import type { Ref } from "react";
import { View } from "react-native";
import { MONTH_NAMES, PAYOFF_GOAL } from "../../copy/payoffGoal";
import type { AccountGoalWrites, AppGoal, GoalWriteResult } from "../../data/accountGoals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SelectField } from "../SelectField/SelectField";
import { useNoticeInstead } from "../SheetModal/savingOff";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import type { ToastTone } from "../Toast/Toast";
import { createStyles } from "./PayoffGoal.styles";

/** The furthest year offered, as web's: 40 years on covers a new mortgage's term. */
const YEARS_AHEAD = 40;

/** Where the goals are: read, being read, a failed read or offline with none read. */
type PayoffGoalStatus = "ready" | "loading" | "error" | "offline";

export interface PayoffGoalProps {
  status: PayoffGoalStatus;
  /** The debt's paid-off-by goal, or null when none is set. */
  goal: AppGoal | null;
  /** The engine's `payoffGoalMonthLabel` for the goal ("June 2027", under the "Paid off by" heading). */
  title?: string | null;
  /** The engine's `payoffGoalLines` for the goal. */
  lines?: ReadonlyArray<string>;
  /** A fact said under the figures, the same for every account of the type (a mortgage's). */
  note?: string | null;
  /** This month (UK): the form offers later months only. */
  today: PayoffGoalMonth;
  accountId: string;
  /** Offline: nothing that writes is offered. */
  offline?: boolean;
  writes: AccountGoalWrites;
  /** Makes an idempotency key (expo-crypto in the app), once per set. */
  makeKey: () => string;
  onRetry?: () => void;
  headingRef?: Ref<TextRef>;
  /** Defaults to "payoff-goal". */
  testID?: string;
}

const isoMonth = (month: number, year: number): string =>
  `${year}-${String(month).padStart(2, "0")}-01`;

const failedWords = (result: GoalWriteResult): string | null => {
  switch (result.status) {
    case "saved":
      return null;
    case "conflict":
      return PAYOFF_GOAL.conflict;
    case "gone":
      return PAYOFF_GOAL.removedElsewhere;
    case "exists":
      return PAYOFF_GOAL.exists;
    case "limit":
      // Only an amount goal counts towards the limit: not expected for a month.
      return saveFailedMessage("client");
    case "failed":
      return saveFailedMessage(result.kind);
  }
};

/**
 * "Paid off by" (owner, 18 Dec 2026), as web's `PayoffGoal`: a month the person picks to have a
 * card, loan or mortgage cleared, and the engine's lines on the monthly payment that would take
 * against the payment saved now. Figures only: nothing here changes the payment (advice boundary
 * R5). Remove asks first. A failed read says so with a way to try again, never "no month".
 */
export function PayoffGoal({
  status,
  goal,
  title = null,
  lines = [],
  note = null,
  today,
  accountId,
  offline = false,
  writes,
  makeKey,
  onRetry,
  headingRef,
  testID = "payoff-goal",
}: PayoffGoalProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: ToastTone; count: number } | null>(
    null,
  );
  // The same set tried again keeps its key, so one that landed but lost its answer is not made twice.
  const lastSet = useRef<{ date: string; key: string } | null>(null);

  const ready = status === "ready";
  const held = useNoticeInstead(formOpen, () => setFormOpen(false));
  const editing = formOpen && !held && !offline && ready;
  const done = (message: string, tone: ToastTone = "done") => {
    setFormOpen(false);
    setError(null);
    setToast((t) => ({ message, tone, count: (t?.count ?? 0) + 1 }));
  };
  const open = () => {
    setError(null);
    setFormOpen(true);
  };

  const save = async (targetDate: string) => {
    if (saving || offline) {
      return;
    }
    setSaving(true);
    setError(null);
    // A change keeps a label saved on web or earlier; a new month has none.
    const fields = { label: goal?.label ?? null, targetAmount: null, targetDate };
    let result: GoalWriteResult;
    if (goal) {
      result = await writes.update(goal.id, fields);
    } else {
      const key = lastSet.current?.date === targetDate ? lastSet.current.key : makeKey();
      lastSet.current = { date: targetDate, key };
      result = await writes.add(accountId, fields, key);
    }
    setSaving(false);
    if (result.status === "gone") {
      done(PAYOFF_GOAL.removedElsewhere, "notice");
      return;
    }
    const words = failedWords(result);
    if (words === null) {
      lastSet.current = null;
      done(goal ? PAYOFF_GOAL.changed : PAYOFF_GOAL.saved);
      return;
    }
    if (result.status === "exists" || result.status === "conflict") {
      // The month read again is the one to show: the form closes on it, so a second Save never
      // writes over a month set on another device.
      lastSet.current = null;
      setFormOpen(false);
    }
    setError(words);
  };

  const remove = async () => {
    setConfirmRemove(false);
    if (!goal || offline) {
      return;
    }
    setSaving(true);
    const result = await writes.remove(goal.id);
    setSaving(false);
    const words = failedWords(result);
    if (words === null) {
      done(PAYOFF_GOAL.removed);
      return;
    }
    setError(words);
  };

  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={PAYOFF_GOAL.title}
        description={ready && goal === null ? PAYOFF_GOAL.description : undefined}
        tile={{ name: "calendar-check", tone: "apricot" }}
        headingRef={headingRef}
        testID={`${testID}-header`}
      />
      {ready && goal === null && !editing && !offline ? (
        <Button
          label={PAYOFF_GOAL.set}
          variant="outline"
          size="sm"
          style={styles.action}
          testID={`${testID}-set`}
          onPress={open}
        />
      ) : null}
      {status === "error" ? (
        <>
          <InlineAlert haptic={false} message={PAYOFF_GOAL.loadError} testID={`${testID}-error`} />
          {onRetry ? (
            <Button
              label={PAYOFF_GOAL.tryAgain}
              variant="outline"
              size="sm"
              style={styles.action}
              testID={`${testID}-retry`}
              onPress={onRetry}
            />
          ) : null}
        </>
      ) : null}
      {status === "offline" ? (
        <Text color="secondary" testID={`${testID}-offline`}>
          {PAYOFF_GOAL.offline}
        </Text>
      ) : null}
      {editing ? (
        <PayoffMonthForm
          initial={goal?.targetDate ?? null}
          today={today}
          saving={saving}
          onSave={(date) => void save(date)}
          onCancel={() => {
            setError(null);
            setFormOpen(false);
          }}
          testID={`${testID}-form`}
        />
      ) : null}
      {ready && goal && !editing ? (
        <View style={styles.goal} testID={`${testID}-goal`}>
          <Text textStyle="heading.sm" testID={`${testID}-title`}>
            {title}
          </Text>
          {lines.map((line) => (
            <Text key={line} tabular>
              {line}
            </Text>
          ))}
          {note ? (
            <Text color="secondary" testID={`${testID}-note`}>
              {note}
            </Text>
          ) : null}
          {offline ? null : (
            <View style={styles.actions}>
              <Button
                label={PAYOFF_GOAL.change}
                variant="outline"
                size="sm"
                disabled={saving}
                testID={`${testID}-change`}
                onPress={open}
              />
              <Button
                label={PAYOFF_GOAL.remove}
                variant="ghost"
                size="sm"
                disabled={saving}
                testID={`${testID}-remove`}
                onPress={() => setConfirmRemove(true)}
              />
            </View>
          )}
        </View>
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-save-error`} /> : null}
      {toast ? (
        <Toast
          key={toast.count}
          message={toast.message}
          tone={toast.tone}
          testID={`${testID}-toast`}
        />
      ) : null}
      {confirmRemove ? (
        <ConfirmDialog
          visible
          title={PAYOFF_GOAL.removeTitle}
          message={PAYOFF_GOAL.removeMessage}
          confirmLabel={PAYOFF_GOAL.remove}
          onConfirm={() => void remove()}
          onCancel={() => setConfirmRemove(false)}
        />
      ) : null}
    </View>
  );
}

interface PayoffMonthFormProps {
  initial: string | null;
  today: PayoffGoalMonth;
  saving: boolean;
  onSave: (targetDate: string) => void;
  onCancel: () => void;
  testID: string;
}

/** A month and a year, each chosen from a list, as web's form. */
function PayoffMonthForm({
  initial,
  today,
  saving,
  onSave,
  onCancel,
  testID,
}: PayoffMonthFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const match = initial ? /^(\d{4})-(\d{2})/.exec(initial) : null;
  const [month, setMonth] = useState(match ? String(Number(match[2])) : "");
  const [year, setYear] = useState(match?.[1] ?? "");
  const [fieldError, setFieldError] = useState<string | null>(null);

  // From this year, or from a saved month's earlier year so changing a passed month starts on it.
  const firstYear = Math.min(today.year, match ? Number(match[1]) : today.year);
  const years = Array.from({ length: today.year + YEARS_AHEAD - firstYear + 1 }, (_, i) =>
    String(firstYear + i),
  );

  const submit = () => {
    if (!month || !year) {
      setFieldError(PAYOFF_GOAL.needBoth);
      return;
    }
    const m = Number(month);
    const y = Number(year);
    if (y * 12 + m <= today.year * 12 + today.month) {
      setFieldError(PAYOFF_GOAL.notLater);
      return;
    }
    onSave(isoMonth(m, y));
  };

  return (
    <View style={styles.form} testID={testID}>
      <FormField label={PAYOFF_GOAL.month} error={fieldError}>
        <SelectField
          label={PAYOFF_GOAL.month}
          options={[
            ...(month === "" ? [{ value: "", label: PAYOFF_GOAL.chooseMonth }] : []),
            ...MONTH_NAMES.map((name, i) => ({ value: String(i + 1), label: name })),
          ]}
          value={month}
          onChange={(next) => {
            setMonth(next);
            setFieldError(null);
          }}
          busy={saving}
          testID={`${testID}-month`}
        />
      </FormField>
      <FormField label={PAYOFF_GOAL.year}>
        <SelectField
          label={PAYOFF_GOAL.year}
          options={[
            ...(year === "" ? [{ value: "", label: PAYOFF_GOAL.chooseYear }] : []),
            ...years.map((y) => ({ value: y, label: y })),
          ]}
          value={year}
          onChange={(next) => {
            setYear(next);
            setFieldError(null);
          }}
          busy={saving}
          testID={`${testID}-year`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={saving ? PAYOFF_GOAL.saving : PAYOFF_GOAL.save}
          size="sm"
          disabled={saving}
          testID={`${testID}-save`}
          onPress={submit}
        />
        <Button
          label={PAYOFF_GOAL.cancel}
          variant="ghost"
          size="sm"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

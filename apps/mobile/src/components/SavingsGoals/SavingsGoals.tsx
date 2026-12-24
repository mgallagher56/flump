import { saveFailedMessage } from "@flump/copy/accountForms";
import { GOAL_FORM, GOALS, REMOVE_GOAL_MESSAGE, removeGoalTitle } from "@flump/copy/savingsGoals";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { AccountGoalWrites, AppGoal, GoalWriteResult } from "../../data/accountGoals";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { GoalCard } from "../GoalCard/GoalCard";
import { GoalForm } from "../GoalForm/GoalForm";
import type { GoalFormValues } from "../GoalForm/GoalForm";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { PageGrid } from "../PageGrid/PageGrid";
import { Screen } from "../Screen/Screen";
import type { ScreenHandle } from "../Screen/Screen";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import type { ToastTone } from "../Toast/Toast";
import { createStyles } from "./SavingsGoals.styles";

/** One goal as the section shows it, in the engine's words. */
export interface GoalItem {
  id: string;
  title: string;
  progress: string | null;
  percent: number | null;
  lines: ReadonlyArray<string>;
  accountId: string;
  /** Named on the Savings screen only. */
  accountName?: string;
}

/** Where the goals are: read, being read, a failed read or offline with none read. */
type SavingsGoalsStatus = "ready" | "loading" | "error" | "offline";

export interface SavingsGoalsProps {
  status: SavingsGoalsStatus;
  items: ReadonlyArray<GoalItem>;
  /** The saved goals, for the form's starting values. */
  records: ReadonlyArray<AppGoal>;
  /** The accounts a new goal can go on; empty hides "Add a goal". */
  accounts: ReadonlyArray<{ id: string; name: string }>;
  /** Savings with every goal spent today (the engine's `goalsSpentTodayText`), shown with two or more. */
  summary?: string | null;
  /**
   * Old goals on an account type that takes no new ones (web's `AccountGoalSection`): no visible
   * heading and no add, "Change goal" and "Remove goal", and nothing at all once none are left and
   * no message is showing.
   */
  legacy?: boolean;
  /** Restored offline: nothing that writes is offered. */
  offline?: boolean;
  writes: AccountGoalWrites;
  /** Makes an idempotency key (expo-crypto in the app), once per add. */
  makeKey: () => string;
  /** The account forms' check of a typed amount, in words. */
  checkAmount?: (value: number | null, text: string) => string | null;
  /** Opens a goal's account (the Savings screen). */
  onOpenAccount?: (accountId: string) => void;
  onRetry?: () => void;
  /** Defaults to "savings-goals". */
  testID?: string;
}

type Sheet = { mode: "create"; key: string } | { mode: "change"; id: string } | null;

const failedWords = (result: GoalWriteResult): string | null => {
  switch (result.status) {
    case "saved":
      return null;
    case "conflict":
      return GOAL_FORM.conflict;
    case "gone":
      return GOAL_FORM.removedElsewhere;
    case "limit":
      return GOAL_FORM.limit;
    case "exists":
      // Only a paid-off-by month answers this, and those are not added here.
      return saveFailedMessage("client");
    case "failed":
      return saveFailedMessage(result.kind);
  }
};

/**
 * "Your goals" (owner, 10 Dec 2026), as web's `SavingsGoals`: what someone is saving for, how far
 * they have got, an estimate of how long the rest could take and their savings with the goal
 * spent. Add and change open the goal form in a sheet; remove asks first. A failed read says so
 * with a way to try again, never "no goals".
 */
export function SavingsGoals({
  status,
  items,
  records,
  accounts,
  summary = null,
  legacy = false,
  offline = false,
  writes,
  makeKey,
  checkAmount,
  onOpenAccount,
  onRetry,
  testID = "savings-goals",
}: SavingsGoalsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const reduceMotion = motion.system || motion.chosen;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AppGoal | null>(null);
  // Outside the sheet: a failed remove, and what the last save did.
  const [listError, setListError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: ToastTone; count: number } | null>(
    null,
  );
  const sheetScroll = useRef<ScreenHandle>(null);
  // The same add tried again keeps its key, so one that landed but lost its answer is not made twice.
  const lastAdd = useRef<{ sheet: string; body: string; key: string } | null>(null);

  const record = sheet?.mode === "change" ? records.find((r) => r.id === sheet.id) : undefined;
  // A change sheet whose goal left the list (a 412's fresh read found it removed elsewhere).
  const goneWhileOpen = sheet?.mode === "change" && record === undefined && !saving;
  const canAdd = !legacy && accounts.length > 0 && !offline && status === "ready";
  const done = (message: string, tone: ToastTone = "done") => {
    setSheet(null);
    setError(null);
    setListError(null);
    setToast((t) => ({ message, tone, count: (t?.count ?? 0) + 1 }));
  };
  const open = (next: Sheet) => {
    setError(null);
    setListError(null);
    setSheet(next);
  };

  const save = async (values: GoalFormValues) => {
    if (!sheet || saving || offline) {
      return;
    }
    setSaving(true);
    setError(null);
    const fields = {
      label: values.label,
      targetAmount: values.targetAmount,
      targetDate: values.targetDate,
    };
    let result: GoalWriteResult;
    if (sheet.mode === "create") {
      const body = JSON.stringify(values);
      const last = lastAdd.current;
      const key = last?.sheet !== sheet.key ? sheet.key : last.body === body ? last.key : makeKey();
      lastAdd.current = { sheet: sheet.key, body, key };
      result = await writes.add(values.accountId, fields, key);
    } else {
      result = await writes.update(sheet.id, fields);
    }
    setSaving(false);
    if (result.status === "gone") {
      // Nothing left to change: the sheet closes and says why.
      done(GOAL_FORM.removedElsewhere, "notice");
      return;
    }
    const words = failedWords(result);
    if (words === null) {
      done(sheet.mode === "create" ? GOALS.saved : GOALS.changed);
      return;
    }
    setError(words);
    sheetScroll.current?.scrollToTop();
  };

  const remove = async () => {
    const goal = removing;
    setRemoving(null);
    if (!goal || offline) {
      return;
    }
    setSaving(true);
    const result = await writes.remove(goal.id);
    setSaving(false);
    const words = failedWords(result);
    if (words === null) {
      done(GOALS.removed);
      return;
    }
    if (sheet) {
      setError(words);
      sheetScroll.current?.scrollToTop();
    } else {
      setListError(words);
    }
  };

  const titleOf = (goal: AppGoal) =>
    items.find((i) => i.id === goal.id)?.title ?? GOAL_FORM.changeTitle;
  const firstAccount = accounts.length === 1 ? (accounts[0]?.id ?? "") : "";
  const initial: GoalFormValues | null = !sheet
    ? null
    : sheet.mode === "create"
      ? { accountId: firstAccount, label: null, targetAmount: null, targetDate: null }
      : record
        ? {
            accountId: record.accountId,
            label: record.label,
            targetAmount: record.targetAmount,
            targetDate: record.targetDate,
          }
        : null;
  const sheetKey = !sheet
    ? ""
    : sheet.mode === "create"
      ? sheet.key
      : `${sheet.id}-${record?.updatedAt ?? ""}`;

  if (legacy && items.length === 0 && !toast && !listError && !sheet && !removing) {
    return null;
  }
  return (
    <View
      style={styles.base}
      testID={testID}
      accessibilityLabel={legacy ? GOALS.accountGoalsLabel : undefined}
    >
      {legacy ? null : (
        <SectionHeader
          title={GOALS.title}
          // Until the goals are read the section says nothing about them: a failed read is never "add one".
          description={
            status !== "ready"
              ? undefined
              : items.length > 0
                ? GOALS.description
                : GOALS.emptyDescription
          }
          tile={{ name: "calendar-check", tone: "sage" }}
          testID={`${testID}-header`}
          action={
            canAdd ? (
              <Button
                label={GOALS.add}
                icon="plus"
                variant="outline"
                size="sm"
                style={styles.action}
                testID={`${testID}-add`}
                onPress={() => open({ mode: "create", key: makeKey() })}
              />
            ) : null
          }
        />
      )}
      {status === "error" ? (
        <>
          <InlineAlert haptic={false} message={GOALS.loadError} testID={`${testID}-error`} />
          {onRetry ? (
            <Button
              label={GOALS.tryAgain}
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
          {GOALS.offline}
        </Text>
      ) : null}
      {status === "ready" && items.length > 0 ? (
        // Web's goal list: two across on a wide page, 12 apart, an odd last card keeping its
        // cell. The cards hold no input (their forms open in a sheet), so a re-wrap loses nothing.
        <PageGrid gap="3" maxColumns={2} oddLastSpans={false} testID={`${testID}-grid`}>
          {items.map((item) => {
            const goal = records.find((r) => r.id === item.id);
            return (
              <GoalCard
                key={item.id}
                title={item.title}
                progress={item.progress}
                percent={item.percent}
                lines={item.lines}
                accountName={item.accountName}
                onOpenAccount={
                  item.accountName && onOpenAccount
                    ? () => onOpenAccount(item.accountId)
                    : undefined
                }
                onChange={
                  offline || !goal ? undefined : () => open({ mode: "change", id: item.id })
                }
                onRemove={offline || !goal ? undefined : () => setRemoving(goal)}
                disabled={saving}
                {...(legacy && { changeLabel: GOALS.changeGoal, removeLabel: GOALS.removeGoal })}
                testID={`${testID}-goal-${item.id}`}
              />
            );
          })}
        </PageGrid>
      ) : null}
      {status === "ready" && summary !== null && items.length > 1 ? (
        <Text tabular testID={`${testID}-summary`}>
          {summary}
        </Text>
      ) : null}
      {goneWhileOpen ? (
        <InlineAlert tone="info" message={GOAL_FORM.removedElsewhere} testID={`${testID}-gone`} />
      ) : null}
      {listError ? <InlineAlert message={listError} testID={`${testID}-list-error`} /> : null}
      {toast ? (
        <Toast
          key={toast.count}
          message={toast.message}
          tone={toast.tone}
          testID={`${testID}-toast`}
        />
      ) : null}
      <SheetModal
        visible={sheet !== null && initial !== null}
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : () => setSheet(null)}
      >
        {sheet && initial ? (
          <Screen testID={`${testID}-sheet`} keyboardAware sheet ref={sheetScroll}>
            <GoalForm
              key={sheetKey}
              mode={sheet.mode}
              initial={initial}
              accounts={sheet.mode === "create" ? accounts : undefined}
              saving={saving}
              error={error}
              offline={offline}
              checkAmount={checkAmount}
              onSave={(values) => void save(values)}
              onTry={() => setError(null)}
              onInvalid={() => sheetScroll.current?.scrollToTop()}
              onCancel={() => setSheet(null)}
              onRemove={record ? () => setRemoving(record) : undefined}
            />
          </Screen>
        ) : null}
      </SheetModal>
      {removing ? (
        // The question, above the sheet when one is open.
        <ConfirmDialog
          visible
          title={removeGoalTitle(titleOf(removing))}
          message={REMOVE_GOAL_MESSAGE}
          confirmLabel={GOAL_FORM.remove}
          onConfirm={() => void remove()}
          onCancel={() => setRemoving(null)}
        />
      ) : null}
    </View>
  );
}

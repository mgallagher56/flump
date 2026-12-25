import {
  editPayLabel,
  PAY_HISTORY,
  PAY_HISTORY_FORM,
  PAY_HISTORY_UNIT,
  payHistoryWords,
  payRowLabel,
  payWithUnit,
  REMOVE_PAY,
  removePayMessage,
} from "@flump/copy/payHistory";
import { samePay, selectPayHistory } from "@flump/finance-engine/pay";
import type { PayHistoryRow, SavedPay, SavedPayChange } from "@flump/finance-engine/pay";
import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewInstance } from "react-native";
import { PayHistoryMovedOnError } from "../../data/payHistory";
import type { PayHistoryChanges } from "../../data/payHistory";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useShowInPage } from "../../navigation/showInPage";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { PayHistoryForm } from "../PayHistoryForm/PayHistoryForm";
import type { PayHistoryAnswer } from "../PayHistoryForm/PayHistoryForm";
import { PayLineChart } from "../PayLineChart/PayLineChart";
import { Screen } from "../Screen/Screen";
import type { ScreenHandle } from "../Screen/Screen";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SheetModal } from "../SheetModal/SheetModal";
import { Skeleton } from "../Skeleton/Skeleton";
import { Text } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import { createStyles, loadingHeight } from "./PayOverTime.styles";

export interface PayOverTimeProps {
  /** Oldest first, or null while none have been read. */
  entries: ReadonlyArray<SavedPayChange> | null;
  loadFailed?: boolean;
  /** A change of pay is kept on this phone, so `held` is not the pay Flump has. */
  waiting?: boolean;
  onRetry: () => void;
  /** The pay on the profile, with any change kept on this phone. */
  held: SavedPay | null;
  /** While nothing has been read: whether a line is coming, so the page keeps its height. */
  hasLine?: boolean;
  /** "YYYY-MM". */
  thisMonth: string;
  ukRules: boolean;
  offline?: boolean;
  changes: PayHistoryChanges;
  testID?: string;
}

const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function BroughtIntoView({ children }: { children: ReactNode }) {
  const showInPage = useShowInPage();
  const [show] = useState(() => showInPage);
  const onView = useCallback(
    (view: ViewInstance | null) => {
      if (view) {
        show(view);
      }
    },
    [show],
  );
  return (
    <View ref={onView} collapsable={false}>
      {children}
    </View>
  );
}

/** Web's `PayOverTime`: the pay saved since each change, as a stepped line and its list. */
export function PayOverTime({
  entries,
  loadFailed = false,
  waiting = false,
  onRetry,
  held,
  hasLine = false,
  thisMonth,
  ukRules,
  offline = false,
  changes,
  testID = "pay-over-time",
}: PayOverTimeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const textScale = useTextScale();
  const motion = useMotionPreference();
  const current = entries?.find((entry) => entry.current) ?? null;
  // A change of pay reaches the history with the save: one kept on the phone is not there yet.
  const behind = current ? !samePay(held, current) : waiting;
  const shownPay = behind ? current : held;
  const page = useMemo(
    () => selectPayHistory(entries ?? [], shownPay, thisMonth),
    [entries, shownPay, thisMonth],
  );
  const [width, setWidth] = useState(0);
  const [target, setTarget] = useState<PayHistoryRow | "new" | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PayHistoryRow | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; count: number } | null>(null);
  const sheetScroll = useRef<ScreenHandle>(null);
  const loading = useDelayedLoading(entries === null && !offline && !loadFailed);
  const say = (message: string) => setToast((t) => ({ message, count: (t?.count ?? 0) + 1 }));

  const saidLast = toast ? (
    <Toast key={toast.count} message={toast.message} testID={`${testID}-toast`} />
  ) : null;
  if (!held && (entries === null || entries.length === 0)) {
    return saidLast;
  }

  const open = (next: PayHistoryRow | "new") => {
    setSaveError(null);
    setListError(null);
    setTarget(next);
  };

  const save = async ({ pay, month, neededMonth }: PayHistoryAnswer) => {
    if (target === null || saving) {
      return;
    }
    const { monthNeeded } = page;
    let monthSaved = false;
    setSaving(true);
    setSaveError(null);
    try {
      if (target !== "new") {
        await changes.change(
          target,
          target.current ? { startMonth: month } : { startMonth: month, ...pay },
        );
      } else {
        if (monthNeeded && neededMonth) {
          const { id, updatedAt, kind, amount } = monthNeeded;
          await (id && updatedAt
            ? changes.change({ id, updatedAt }, { startMonth: neededMonth })
            : changes.add({ kind, amount, startMonth: neededMonth }));
          monthSaved = true;
        }
        await changes.add({ ...pay, startMonth: month });
      }
      setTarget(null);
      say(PAY_HISTORY_FORM.saved);
    } catch (error) {
      // The form holds the pay as it was, so it closes and the list shows it as it is now.
      if (error instanceof PayHistoryMovedOnError) {
        setTarget(null);
        setListError(error.message);
        return;
      }
      setSaveError(
        monthSaved ? PAY_HISTORY_FORM.halfSaved : messageOf(error, PAY_HISTORY_FORM.saveFailed),
      );
      sheetScroll.current?.scrollToTop();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: PayHistoryRow) => {
    setRemoving(null);
    setTarget(null);
    try {
      await changes.remove(row.id);
      say(PAY_HISTORY_FORM.removed);
    } catch (error) {
      setListError(messageOf(error, PAY_HISTORY_FORM.removeFailed));
    }
  };

  const { line, rows, now } = page;
  const words = payHistoryWords(page);
  const editable = !offline && !behind;
  const notice = behind && waiting ? PAY_HISTORY.waiting : null;
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={PAY_HISTORY.title}
        description={PAY_HISTORY_UNIT[now?.pay.kind ?? rows[0]?.kind ?? "salary"]}
        tile={{ name: "chart-line", tone: "rose" }}
      />
      {entries ? (
        <Card>
          <View style={styles.card}>
            {/* With nothing read but a change waiting, what Flump holds is not known here. */}
            {now || !behind ? (
              <View style={styles.words}>
                <Text textStyle="heading.sm" tabular testID={`${testID}-now`}>
                  {words.title}
                </Text>
                {words.change ? (
                  <Text color="secondary" tabular>
                    {words.change}
                  </Text>
                ) : null}
                {words.prompt ? (
                  <Text color="secondary" tabular>
                    {words.prompt}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {line ? <PayLineChart line={line} testID={`${testID}-line`} /> : null}
            {line && !line.fromZero ? (
              <Text textStyle="body.sm" color="secondary">
                {PAY_HISTORY.scale}
              </Text>
            ) : null}
            {notice ? (
              <InlineAlert
                tone="info"
                haptic={false}
                message={notice}
                testID={`${testID}-waiting`}
              />
            ) : null}
            {rows.length > 0 ? (
              <CollapsibleDrawer
                label={PAY_HISTORY.show}
                openLabel={PAY_HISTORY.hide}
                testID={`${testID}-rows`}
              >
                {rows.map((row, i) => (
                  <View
                    key={row.id}
                    style={[
                      styles.row,
                      stacked ? styles.rowStacked : null,
                      i > 0 ? styles.divided : null,
                    ]}
                    testID={`${testID}-row-${row.id}`}
                  >
                    <View style={styles.rowWords}>
                      <Text tabular>{payWithUnit(row)}</Text>
                      <Text color="secondary" tabular>
                        {payRowLabel(row)}
                      </Text>
                    </View>
                    {editable ? (
                      <Button
                        label={PAY_HISTORY.edit}
                        accessibilityLabel={editPayLabel(row)}
                        variant="ghost"
                        flush={stacked ? "start" : undefined}
                        size="sm"
                        testID={`${testID}-edit-${row.id}`}
                        onPress={() => open(row)}
                      />
                    ) : null}
                  </View>
                ))}
              </CollapsibleDrawer>
            ) : null}
            {editable && held ? (
              <Button
                label={PAY_HISTORY.add}
                variant="secondary"
                size="sm"
                style={styles.add}
                testID={`${testID}-add`}
                onPress={() => open("new")}
              />
            ) : null}
          </View>
        </Card>
      ) : offline ? (
        <InlineAlert
          tone="info"
          haptic={false}
          message={PAY_HISTORY.needsConnection}
          testID={`${testID}-offline`}
        />
      ) : loadFailed ? (
        <>
          <InlineAlert
            haptic={false}
            message={PAY_HISTORY.loadFailed}
            testID={`${testID}-load-error`}
          />
          <Button
            label={PAY_HISTORY.tryAgain}
            variant="secondary"
            size="sm"
            style={styles.add}
            testID={`${testID}-retry`}
            onPress={onRetry}
          />
        </>
      ) : (
        <Card>
          <View
            style={{ minHeight: loadingHeight(theme, { hasLine, width, textScale }) }}
            onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
            testID={`${testID}-loading-card`}
          >
            {loading ? <Skeleton label={PAY_HISTORY.loading} testID={`${testID}-loading`} /> : null}
          </View>
        </Card>
      )}
      {listError ? (
        <BroughtIntoView key={listError}>
          <InlineAlert message={listError} testID={`${testID}-error`} />
        </BroughtIntoView>
      ) : null}
      {saidLast}
      <SheetModal
        visible={target !== null}
        animationType={motion.system || motion.chosen ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : () => setTarget(null)}
      >
        {target ? (
          <Screen testID={`${testID}-sheet`} keyboardAware sheet ref={sheetScroll}>
            <PayHistoryForm
              target={target}
              page={page}
              thisMonth={thisMonth}
              ukRules={ukRules}
              saving={saving}
              error={saveError}
              onSave={(answer) => void save(answer)}
              onRemove={setRemoving}
              onCancel={() => setTarget(null)}
            />
          </Screen>
        ) : null}
      </SheetModal>
      {removing ? (
        <ConfirmDialog
          visible
          title={REMOVE_PAY.title}
          message={removePayMessage(removing)}
          confirmLabel={REMOVE_PAY.confirm}
          onConfirm={() => void remove(removing)}
          onCancel={() => setRemoving(null)}
        />
      ) : null}
    </View>
  );
}

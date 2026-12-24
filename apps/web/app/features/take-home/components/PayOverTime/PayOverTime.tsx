import {
  editPayLabel,
  PAY_HISTORY,
  PAY_HISTORY_FORM,
  PAY_HISTORY_UNIT,
  payHistoryWords,
  payLineSummary,
  payRowLabel,
  payWithUnit,
  REMOVE_PAY,
  removePayMessage,
} from "@flump/copy/payHistory";
import { selectPayHistory } from "@flump/finance-engine";
import type { PayHistoryRow, SavedPay, SavedPayChange } from "@flump/finance-engine";
import { ChartLine, Pencil, Plus } from "@flump/icons/web";
import {
  Button,
  Card,
  ChartFigure,
  CollapsibleDrawer,
  ConfirmDialog,
  Icon,
  IconButton,
  InlineAlert,
  PageSection,
  useOptionalToast,
  VisuallyHidden,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { addPay, changePay, PayHistoryMovedOnError, removePay } from "~/services/payHistory";
import { PayHistoryDialog } from "../PayHistoryDialog/PayHistoryDialog";
import type { PayHistoryDialogProps } from "../PayHistoryDialog/PayHistoryDialog";
import { PayLineChart } from "../PayLineChart/PayLineChart";
import {
  payCard,
  payNote,
  payRow,
  payRowAmount,
  payRowMonth,
  payRows,
  payTitle,
  payWords,
} from "./PayOverTime.styles";

export interface PayOverTimeProps {
  /** Oldest first, or null when they could not be read. */
  entries: ReadonlyArray<SavedPayChange> | null;
  /** The pay on the profile. */
  held: SavedPay | null;
  /** "YYYY-MM". */
  thisMonth: string;
  ukRules: boolean;
  /** Reads the page's saved data again after a change. */
  onChanged: () => Promise<void>;
}

/** What the person has been paid since each change: a stepped line, and the list it is drawn from. */
export const PayOverTime: FC<PayOverTimeProps> = ({
  entries,
  held,
  thisMonth,
  ukRules,
  onChanged,
}) => {
  const page = useMemo(
    () => selectPayHistory(entries ?? [], held, thisMonth),
    [entries, held, thisMonth],
  );
  const toast = useOptionalToast()?.toast;
  const [target, setTarget] = useState<PayHistoryDialogProps["target"]>(null);
  const [movedOn, setMovedOn] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [removing, setRemoving] = useState<PayHistoryRow | null>(null);
  const [removePending, setRemovePending] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  if (entries && !held && entries.length === 0) {
    return null;
  }

  const open = (next: PayHistoryDialogProps["target"]) => {
    setMovedOn(false);
    setTarget(next);
  };

  const retry = async () => {
    setRetrying(true);
    await onChanged();
    setRetrying(false);
  };

  const save: PayHistoryDialogProps["onSave"] = async (saved, { pay, month, neededMonth }) => {
    const { monthNeeded } = page;
    let monthSaved = false;
    try {
      if (saved !== "new") {
        await changePay(
          saved,
          saved.current ? { startMonth: month } : { startMonth: month, ...pay },
        );
      } else {
        if (monthNeeded && neededMonth) {
          const { id, updatedAt, kind, amount } = monthNeeded;
          await (id && updatedAt
            ? changePay({ id, updatedAt }, { startMonth: neededMonth })
            : addPay({ kind, amount, startMonth: neededMonth }));
          monthSaved = true;
        }
        await addPay({ ...pay, startMonth: month });
      }
    } catch (error) {
      // The form holds the pay as it was, so it closes and the list shows it as it is now.
      if (error instanceof PayHistoryMovedOnError) {
        setMovedOn(true);
        return;
      }
      throw monthSaved ? new Error(PAY_HISTORY_FORM.halfSaved, { cause: error }) : error;
    } finally {
      await onChanged();
    }
    toast?.({ title: PAY_HISTORY_FORM.saved, tone: "positive" });
  };

  const remove = async () => {
    if (!removing) {
      return;
    }
    setRemovePending(true);
    setRemoveError(null);
    try {
      await removePay(removing.id);
      setRemoving(null);
      toast?.({ title: PAY_HISTORY_FORM.removed, tone: "positive" });
    } catch (error) {
      setRemoveError(error instanceof Error ? error.message : PAY_HISTORY_FORM.removeFailed);
    } finally {
      await onChanged();
      setRemovePending(false);
    }
  };

  const words = payHistoryWords(page);
  const { line, rows, now } = page;
  const kind = now?.pay.kind ?? rows[0]?.kind ?? "salary";
  return (
    <PageSection
      action={
        entries && held ? (
          <Button
            data-testid="add-earlier-pay"
            id="add-earlier-pay"
            size="sm"
            variant="secondary"
            onClick={() => open("new")}
          >
            <Icon icon={Plus} size="sm" />
            {PAY_HISTORY.add}
          </Button>
        ) : undefined
      }
      description={PAY_HISTORY_UNIT[kind]}
      icon={ChartLine}
      id="pay-over-time"
      title={PAY_HISTORY.title}
      tone="rose"
    >
      <Card grain="standard" padding="md">
        {entries ? (
          <div className={payCard()}>
            {line ? (
              <ChartFigure
                legend={
                  line.fromZero ? undefined : <p className={payNote()}>{PAY_HISTORY.scale}</p>
                }
                summary={words.change ?? ""}
                title={words.title}
              >
                <VisuallyHidden>{payLineSummary(line)}</VisuallyHidden>
                <PayLineChart line={line} />
              </ChartFigure>
            ) : (
              <div className={payWords()}>
                <h3 className={payTitle()}>{words.title}</h3>
                {words.change ? <p className={payNote()}>{words.change}</p> : null}
                {words.prompt ? <p className={payNote()}>{words.prompt}</p> : null}
              </div>
            )}
            {rows.length > 0 ? (
              <CollapsibleDrawer
                openLabel={PAY_HISTORY.hide}
                title={PAY_HISTORY.show}
                variant="quiet"
              >
                <ul className={payRows()} data-testid="pay-history-rows" id="pay-history-rows">
                  {rows.map((row) => (
                    <li className={payRow()} key={row.id}>
                      <span className={payRowMonth()}>{payRowLabel(row)}</span>
                      <span className={payRowAmount()}>{payWithUnit(row)}</span>
                      <IconButton
                        data-testid={`edit-pay-${row.id}`}
                        id={`edit-pay-${row.id}`}
                        label={editPayLabel(row)}
                        size="sm"
                        variant="ghost"
                        onClick={() => open(row)}
                      >
                        <Icon icon={Pencil} size="sm" />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              </CollapsibleDrawer>
            ) : null}
          </div>
        ) : (
          <InlineAlert
            action={
              <Button
                data-testid="pay-history-retry"
                id="pay-history-retry"
                pending={retrying}
                size="sm"
                variant="secondary"
                onClick={() => void retry()}
              >
                {PAY_HISTORY.tryAgain}
              </Button>
            }
            tone="danger"
          >
            {PAY_HISTORY.loadFailed}
          </InlineAlert>
        )}
      </Card>
      {movedOn ? (
        <InlineAlert tone="warning">{PAY_HISTORY_FORM.changedElsewhere}</InlineAlert>
      ) : null}
      <PayHistoryDialog
        page={page}
        target={target}
        thisMonth={thisMonth}
        ukRules={ukRules}
        onClose={() => setTarget(null)}
        onRemove={(row) => {
          setTarget(null);
          setRemoveError(null);
          setRemoving(row);
        }}
        onSave={save}
      />
      <ConfirmDialog
        confirmLabel={REMOVE_PAY.confirm}
        description={removing ? removePayMessage(removing) : ""}
        error={removeError}
        id="remove-pay-dialog"
        open={removing !== null}
        pending={removePending}
        scope="single"
        title={REMOVE_PAY.title}
        tone="danger"
        onConfirm={() => void remove()}
        onOpenChange={(next) => {
          if (!next && !removePending) {
            setRemoving(null);
          }
        }}
      />
    </PageSection>
  );
};

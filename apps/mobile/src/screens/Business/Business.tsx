import type {
  BusinessCostDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
} from "@flump/api-contract";
import {
  BUSINESS_AMOUNT_WORD,
  BUSINESS_CONFIRM,
  BUSINESS_PAGE as COPY,
  BUSINESS_PHONE,
  BUSINESS_RECEIPT_CHECK,
  BUSINESS_SAVED,
  businessCostLine,
  businessMonthLine,
  businessOwedLabel,
  businessOwedLine,
  businessPaidLine,
  businessPaymentLine,
  businessRepaidLine,
  deleteBusinessCostTitle,
} from "@flump/copy/business";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import { moneyIn } from "@flump/copy/splitCosts";
import { selectMonthBars } from "@flump/finance-engine/bar-history";
import {
  businessCostTotals,
  businessPaidAmounts,
  businessPaymentTotals,
  businessShare,
  groupBusinessCosts,
  isOwedBack,
} from "@flump/finance-engine/business-costs";
import type { BusinessCostRow } from "@flump/finance-engine/business-costs";
import { getUkCalendarDate } from "@flump/finance-engine/self-assessment";
import { displayCurrency, formatDate } from "@flump/format";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { BusinessCostForm } from "../../components/BusinessCostForm/BusinessCostForm";
import { BusinessNameForm } from "../../components/BusinessNameForm/BusinessNameForm";
import { BusinessPaymentForm } from "../../components/BusinessPaymentForm/BusinessPaymentForm";
import { BusinessRepayForm } from "../../components/BusinessRepayForm/BusinessRepayForm";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { HistoryBars } from "../../components/HistoryBars/HistoryBars";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { ReceiptViewerSheet } from "../../components/ReceiptViewerSheet/ReceiptViewerSheet";
import { receiptName } from "../../components/ReceiptViewerSheet/useReceiptViewer";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { TRY_AGAIN } from "../../copy/auth";
import { useBusiness, useBusinessChanges } from "../../data/business";
import type { BusinessChange } from "../../data/business";
import { useProfile } from "../../data/profile";
import { businessReceiptPath } from "../../data/receiptFiles";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useReceiptNoticeShown } from "../../features/receipts/useReceiptNotice";
import type { ReceiptNotice } from "../../features/receipts/useReceiptNotice";
import { useReceiptPick } from "../../features/receipts/useReceiptPick";
import { usePageActions } from "../../navigation/pageActions";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { addKey, forgetAddKey } from "./addKeys";
import { createStyles } from "./Business.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** The business's own pages: its Home, what it pays for, and what has been paid. */
export type BusinessPageName = "home" | "costs" | "payments";

export interface BusinessProps {
  page: BusinessPageName;
  /** Nothing here is held on the phone, so with no connection the page says so. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  header?: (title: string) => ReactNode;
  /** A seam for the tests. */
  now?: () => Date;
}

/**
 * The sheet that is open. `version` is the one an edit sends, so a change made somewhere else
 * meanwhile is refused, not overwritten. A first name has none.
 */
type Open =
  | { kind: "name"; version: string | undefined }
  | { kind: "new-cost" }
  | { kind: "cost"; cost: BusinessCostDto; version: string }
  | { kind: "new-payment" }
  | { kind: "payment"; payment: BusinessPaymentDto; version: string }
  /** `owed` is what it said it would mark when it opened. */
  | { kind: "repay"; owed: string };

const DESCRIPTION: Readonly<Record<BusinessPageName, string>> = {
  home: COPY.description,
  costs: COPY.costsDescription,
  payments: COPY.paymentsDescription,
};

/** Home is headed by the company's own name. */
const TITLE: Readonly<Partial<Record<BusinessPageName, string>>> = {
  costs: COPY.costsTitle,
  payments: COPY.paymentsTitle,
};

/** Home shows the next few only: Costs has them all. */
const COMING_UP = 5;

/** A list of more keeps the rest behind a control. */
const VISIBLE_PAYMENTS = 8;

const REPAY = "repay";

/** The cost or payment that is open, if one is. */
const recordIn = (open: Open | null) =>
  open?.kind === "cost" ? open.cost : open?.kind === "payment" ? open.payment : null;

/**
 * The pages under `/app/business` on the phone. One screen, as a cost or a payment opens over any of
 * them and is saved, refused and closed in the same way.
 */
export function Business({
  page,
  offline,
  onRetry,
  onSignOut,
  header = () => null,
  now = () => new Date(),
}: BusinessProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { system, chosen } = useMotionPreference();
  const profile = useProfile();
  const query = useBusiness({ enabled: !offline });
  const change = useBusinessChanges();
  const sheetScroll = useRef<ScreenHandle>(null);
  const [open, setOpen] = useState<Open | null>(null);
  /** Asked over the open cost or payment. */
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What became of a form that closed by itself, said on the page. */
  const [gone, setGone] = useState<string | null>(null);
  const [receiptNotice, setReceiptNotice] = useState<ReceiptNotice | null>(null);
  const [toast, setToast] = useState<{ text: string; count: number } | null>(null);
  /** The cost or payment whose delete had no clear answer, or `REPAY` for marking as paid back. */
  const [unsureOf, setUnsureOf] = useState<string | null>(null);
  const receiptPick = useReceiptPick();
  const pageRef = useRef<ScreenHandle>(null);
  const showTop = useCallback(() => pageRef.current?.scrollToTop(), []);
  useReceiptNoticeShown(receiptNotice, showTop);
  // This is said at the top, and the lists are long.
  useEffect(() => {
    if (gone) {
      showTop();
    }
  }, [gone, showTop]);
  // One save at a time, also between a press and the next render.
  const sending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const { data } = query;
  const skeleton = useDelayedLoading(data === undefined && query.error === null && !offline);
  const currency = profile.data?.currency ?? displayCurrency();

  const close = () => {
    setAsking(false);
    setError(null);
    setOpen(null);
  };
  const say = (text: string) => setToast((last) => ({ text, count: (last?.count ?? 0) + 1 }));
  const start = (next: Open) => {
    setGone(null);
    setToast(null);
    setUnsureOf(null);
    setError(null);
    setOpen(next);
  };

  const addCost = {
    id: "business-cost",
    label: COPY.addCost,
    onPress: () => start({ kind: "new-cost" }),
  };
  const addPayment = {
    id: "business-payment",
    label: COPY.addPayment,
    onPress: () => start({ kind: "new-payment" }),
  };
  // Both on every page, as web's add button has, with the page's own first. A cost needs a business.
  usePageActions(
    !data?.business ? [] : page === "costs" ? [addCost, addPayment] : [addPayment, addCost],
  );

  // Deleted somewhere else, or here with the answer lost: there is nothing left to change.
  const openRecord = recordIn(open);
  if (openRecord && !saving && data && !holds(data, openRecord.id)) {
    const payment = open?.kind === "payment";
    close();
    if (unsureOf === openRecord.id) {
      say(BUSINESS_SAVED[payment ? "delete-payment" : "delete-cost"]);
    } else {
      setGone(payment ? BUSINESS_PHONE.paymentGone : BUSINESS_PHONE.gone);
    }
  }

  // Nothing is left to mark: it was marked somewhere else, or here with the answer lost.
  if (open?.kind === "repay" && !saving && data && !data.payments.some(isOwedBack)) {
    close();
    if (unsureOf === REPAY) {
      say(BUSINESS_SAVED["repay-payments"]);
    }
  }

  const send = async (request: BusinessChange) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setSaving(true);
    setError(null);
    setReceiptNotice(null);
    const { outcome, latest } = await change(request);
    sending.current = false;
    if (
      (request.intent === "add-cost" || request.intent === "add-payment") &&
      (outcome.status === "saved" || (outcome.status === "refused" && outcome.keyUsed))
    ) {
      forgetAddKey(request.intent);
    }
    if (!mounted.current) {
      return;
    }
    setSaving(false);
    const deleting = request.intent === "delete-cost" || request.intent === "delete-payment";
    // A delete that finds nothing to delete has done its job.
    if (outcome.status === "saved" || (deleting && latest && !holds(latest, request.id))) {
      const problem = outcome.status === "saved" ? outcome.receipt : undefined;
      close();
      say(problem ? BUSINESS_RECEIPT_CHECK : BUSINESS_SAVED[request.intent]);
      if (problem) {
        setReceiptNotice({
          tone: problem.kind === "note" ? "info" : "danger",
          message: problem.message,
        });
      }
      return;
    }
    if (outcome.status === "failed" && (deleting || request.intent === "repay-payments")) {
      setUnsureOf(deleting ? request.id : REPAY);
    }
    if (
      request.intent === "repay-payments" &&
      outcome.status === "refused" &&
      latest &&
      !latest.payments.some(isOwedBack)
    ) {
      // Nothing is left to mark, so why it was refused is said on the page.
      close();
      setGone(outcome.line);
      return;
    }
    if (outcome.status === "conflict") {
      // What was typed stays, and the next save replaces the latest.
      setOpen((form) => withLatest(form, latest));
    }
    setError(
      {
        conflict: CONFLICT_MESSAGE,
        failed: BUSINESS_PHONE.saveFailed,
        refused: outcome.status === "refused" ? outcome.line : "",
      }[outcome.status],
    );
    sheetScroll.current?.scrollToTop();
  };

  // An open form keeps what was typed until the connection is back.
  if (offline && open === null) {
    return (
      <>
        {header(COPY.title)}
        <Offline onRetry={onRetry} onSignOut={onSignOut} />
      </>
    );
  }

  const money = (amount: number, other = currency) => moneyIn(other)(amount);
  const today = getUkCalendarDate(now());
  const costs = data?.costs ?? [];
  const totals = businessCostTotals(costs);
  const groups = groupBusinessCosts(costs, today);
  const payments = data?.payments ?? [];
  const paid = businessPaymentTotals(payments);
  const owedLine = businessOwedLine(money(paid.owedBack), paid.owedCount);

  const form = () => {
    switch (open?.kind) {
      case "name":
        return (
          <BusinessNameForm
            name={data?.business?.name ?? null}
            offline={offline}
            saving={saving}
            error={error}
            onSave={(name) =>
              void send({ intent: "save-business", body: { name }, version: open.version })
            }
            onCancel={close}
          />
        );
      case "new-cost":
      case "cost":
        return (
          <BusinessCostForm
            cost={open.kind === "cost" ? open.cost : null}
            currency={currency}
            offline={offline}
            saving={saving}
            error={error}
            onSave={(body) =>
              void send(
                open.kind === "cost"
                  ? { intent: "update-cost", id: open.cost.id, body, version: open.version }
                  : { intent: "add-cost", body, key: addKey("add-cost") },
              )
            }
            onDelete={() => setAsking(true)}
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onCancel={close}
          />
        );
      case "new-payment":
      case "payment": {
        const payment = open.kind === "payment" ? open.payment : null;
        return (
          <ReceiptViewerSheet>
            {(view) => (
              <BusinessPaymentForm
                payment={payment}
                costs={costs}
                currency={currency}
                today={today}
                offline={offline}
                saving={saving}
                error={error}
                {...receiptPick}
                onViewReceipt={
                  payment?.receiptFilename && view
                    ? () =>
                        view({
                          path: businessReceiptPath(payment.id),
                          recordName: payment.name,
                          filename: receiptName(payment.receiptFilename, payment.receiptMimeType),
                          mimeType: payment.receiptMimeType,
                        })
                    : undefined
                }
                onSave={(body, receipt) =>
                  void send(
                    open.kind === "payment"
                      ? {
                          intent: "update-payment",
                          id: open.payment.id,
                          body,
                          version: open.version,
                          receipt,
                        }
                      : { intent: "add-payment", body, key: addKey("add-payment"), receipt },
                  )
                }
                onDelete={() => setAsking(true)}
                onInvalid={() => sheetScroll.current?.scrollToTop()}
                onCancel={close}
              />
            )}
          </ReceiptViewerSheet>
        );
      }
      case "repay":
        return (
          <BusinessRepayForm
            owed={paid.owedCount > 0 ? owedLine : open.owed}
            today={today}
            offline={offline}
            saving={saving}
            error={error}
            onSave={(repaidOn) =>
              void send({
                intent: "repay-payments",
                body: {
                  paymentIds: payments.filter(isOwedBack).map((p) => p.id),
                  total: paid.owedBack,
                  repaidOn,
                },
              })
            }
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onCancel={close}
          />
        );
      default:
        return null;
    }
  };

  const rows = (of: Array<BusinessCostRow<BusinessCostDto>>) => (
    <Card padding="none">
      {of.map((row, i) => (
        <SplitRow
          key={row.cost.id}
          label={row.cost.name}
          detail={businessCostLine(row, { money, date: formatDate }) || undefined}
          figure={row.amount === null ? COPY.varies : money(row.amount)}
          figureDetail={BUSINESS_AMOUNT_WORD[row.cost.frequency]}
          divided={i > 0}
          onPress={() => start({ kind: "cost", cost: row.cost, version: row.cost.updatedAt })}
          accessibilityHint={BUSINESS_PHONE.openCost}
          testID={`business-cost-${row.cost.id}`}
        />
      ))}
    </Card>
  );

  const paymentRow = (payment: BusinessPaymentDto, i: number) => (
    <SplitRow
      key={payment.id}
      label={payment.name}
      detail={businessPaymentLine(payment, { money, date: formatDate })}
      figure={money(businessShare(payment.amount, payment.sharePercent))}
      figureDetail={
        isOwedBack(payment)
          ? COPY.owed
          : payment.repaidOn
            ? businessRepaidLine(formatDate(payment.repaidOn))
            : undefined
      }
      divided={i > 0}
      onPress={() => start({ kind: "payment", payment, version: payment.updatedAt })}
      accessibilityHint={BUSINESS_PHONE.openPayment}
      testID={`business-payment-${payment.id}`}
    />
  );
  const olderPayments = payments.slice(VISIBLE_PAYMENTS);

  const noActiveCosts = (
    <EmptyState
      title={COPY.noActiveTitle}
      description={COPY.noActiveDescription}
      testID="business-no-costs"
    />
  );
  const owedBack =
    paid.owedCount > 0 ? (
      <View style={styles.section}>
        <SectionHeader
          title={COPY.owedTitle}
          description={COPY.owedDescription}
          tile={{ name: "hand-coins", tone: "rose" }}
          testID="business-owed"
        />
        <Card padding="none">
          <SplitRow
            label={businessOwedLabel(paid.owedCount)}
            figure={money(paid.owedBack)}
            testID="business-owed-total"
          />
        </Card>
        <Button
          label={COPY.repay}
          variant="secondary"
          testID="business-repay"
          onPress={() => start({ kind: "repay", owed: owedLine })}
        />
      </View>
    ) : null;
  const comingUp = groups.active.filter((row) => row.nextDate !== null).slice(0, COMING_UP);

  const body = () => {
    if (data === undefined) {
      return query.error !== null ? (
        <ErrorState
          heading={BUSINESS_PHONE.errorTitle}
          body={BUSINESS_PHONE.errorBody}
          testID="business-error"
          retryTestID="business-retry"
          onRetry={() => void query.refetch()}
        />
      ) : skeleton ? (
        <Skeleton label={BUSINESS_PHONE.loading} testID="business-loading" />
      ) : null;
    }
    const { business } = data;
    if (business === null) {
      return (
        <EmptyState
          title={COPY.emptyTitle}
          description={COPY.emptyDescription}
          actions={[
            {
              label: COPY.start,
              testID: "business-start",
              onPress: () => start({ kind: "name", version: undefined }),
            },
          ]}
          testID="business-empty"
        />
      );
    }
    return (
      <>
        <Text color="secondary">{DESCRIPTION[page]}</Text>
        {query.error === null ? null : (
          <View style={styles.section}>
            <InlineAlert
              tone="info"
              message={BUSINESS_PHONE.outOfDate}
              testID="business-out-of-date"
            />
            <Button
              label={TRY_AGAIN}
              variant="secondary"
              pending={query.isFetching}
              testID="business-read-again"
              onPress={() => void query.refetch()}
            />
          </View>
        )}
        {page === "home" ? (
          <>
            {totals.regular > 0 ? (
              <HeroFigure
                label={COPY.yearTitle}
                value={totals.aYear}
                text={money(totals.aYear)}
                caption={businessMonthLine(money(totals.aMonth), totals.regular)}
                explain={`${COPY.yearExplain} ${COPY.record}`}
                testID="business-year"
              />
            ) : null}
            {owedBack}
            {comingUp.length > 0 ? (
              <View style={styles.section}>
                <SectionHeader
                  title={COPY.comingUpTitle}
                  tile={{ name: "calendar-check", tone: "rose" }}
                  testID="business-coming-up"
                />
                {rows(comingUp)}
              </View>
            ) : null}
            {groups.active.length === 0 ? noActiveCosts : null}
            <Button
              label={COPY.editName}
              variant="secondary"
              testID="business-edit-name"
              onPress={() => start({ kind: "name", version: business.updatedAt })}
            />
          </>
        ) : null}
        {page === "costs" ? (
          <>
            <Button
              label={COPY.addCost}
              icon="plus"
              testID="business-add-cost"
              onPress={addCost.onPress}
            />
            <View style={styles.section}>
              <SectionHeader
                title={COPY.activeTitle}
                tile={{ name: "briefcase", tone: "rose" }}
                testID="business-costs"
              />
              {groups.active.length > 0 ? rows(groups.active) : noActiveCosts}
            </View>
            {groups.planned.length > 0 ? (
              <View style={styles.section}>
                <SectionHeader
                  title={COPY.plannedTitle}
                  description={COPY.plannedDescription}
                  tile={{ name: "calendar-check", tone: "rose" }}
                  testID="business-planned"
                />
                {rows(groups.planned)}
              </View>
            ) : null}
            {groups.ended.length > 0 ? (
              <CollapsibleSection title={COPY.endedTitle} testID="business-ended">
                {rows(groups.ended)}
              </CollapsibleSection>
            ) : null}
          </>
        ) : null}
        {page === "payments" ? (
          <>
            {owedBack}
            <View style={styles.section}>
              <SectionHeader
                title={COPY.allPaymentsTitle}
                tile={{ name: "receipt", tone: "rose" }}
                testID="business-payments"
                action={
                  <Button
                    label={COPY.addPayment}
                    icon="plus"
                    variant="secondary"
                    size="sm"
                    testID="business-add-payment"
                    onPress={addPayment.onPress}
                  />
                }
              />
              {payments.length > 0 ? (
                <Text color="secondary" tabular>
                  {businessPaidLine(money(paid.paid), payments.length)}
                </Text>
              ) : null}
              <HistoryBars
                bars={selectMonthBars(businessPaidAmounts(payments), today)}
                of="businessPayments"
                currency={currency}
                testID="business-paid-each-month"
              />
              {payments.length > 0 ? (
                <Card padding="none">
                  {payments.slice(0, VISIBLE_PAYMENTS).map(paymentRow)}
                  {olderPayments.length > 0 ? (
                    <CollapsibleDrawer
                      inset
                      label={BUSINESS_PHONE.allPayments}
                      openLabel={BUSINESS_PHONE.fewerPayments}
                      testID="business-older-payments"
                    >
                      {olderPayments.map(paymentRow)}
                    </CollapsibleDrawer>
                  ) : null}
                </Card>
              ) : (
                <EmptyState
                  title={COPY.noPaymentsTitle}
                  description={COPY.noPaymentsDescription}
                  testID="business-no-payments"
                />
              )}
            </View>
          </>
        ) : null}
      </>
    );
  };

  return (
    <Screen
      edges={EDGES}
      testID="business"
      ref={pageRef}
      onRefresh={data === undefined || offline ? undefined : () => query.refetch()}
    >
      {header(data?.business ? (TITLE[page] ?? data.business.name) : COPY.title)}
      {toast && open === null ? (
        <Toast key={toast.count} message={toast.text} onInPage={showTop} testID="business-toast" />
      ) : null}
      {receiptNotice && open === null ? (
        <InlineAlert
          haptic={false}
          tone={receiptNotice.tone}
          message={receiptNotice.message}
          // Said by `useReceiptNoticeShown`, after the saved toast, so once.
          announce={false}
          testID="business-receipt-notice"
        />
      ) : null}
      {gone ? <InlineAlert message={gone} testID="business-gone" /> : null}
      {body()}
      <SheetModal
        visible={open !== null}
        animationType={system || chosen ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : close}
      >
        {open ? (
          <Screen testID="business-sheet" keyboardAware sheet ref={sheetScroll}>
            {form()}
          </Screen>
        ) : null}
        <ConfirmDialog
          visible={asking && openRecord !== null}
          title={deleteBusinessCostTitle(openRecord?.name ?? "")}
          message={
            open?.kind === "payment"
              ? BUSINESS_CONFIRM.deletePaymentDescription
              : BUSINESS_CONFIRM.deleteDescription
          }
          confirmLabel={
            open?.kind === "payment" ? BUSINESS_CONFIRM.deletePayment : BUSINESS_CONFIRM.delete
          }
          onConfirm={() => {
            setAsking(false);
            if (openRecord) {
              const intent = open?.kind === "payment" ? "delete-payment" : "delete-cost";
              void send({ intent, id: openRecord.id });
            }
          }}
          onCancel={() => setAsking(false)}
        />
      </SheetModal>
    </Screen>
  );
}

/** The open form, set to send the version now held. */
function withLatest(
  form: Open | null,
  latest: ReturnType<typeof useBusiness>["data"],
): Open | null {
  if (form?.kind === "name") {
    // None once the business itself is gone, so the next save starts it again.
    return { ...form, version: latest?.business?.updatedAt };
  }
  if (form?.kind === "payment") {
    const payment = latest?.payments.find((p) => p.id === form.payment.id);
    return payment ? { kind: "payment", payment, version: payment.updatedAt } : form;
  }
  const cost = form?.kind === "cost" && latest?.costs.find((c) => c.id === form.cost.id);
  return cost ? { kind: "cost", cost, version: cost.updatedAt } : form;
}

/** Whether a cost or a payment is still there. */
const holds = ({ costs, payments }: BusinessOverviewResponse, id: string) =>
  costs.some((c) => c.id === id) || payments.some((p) => p.id === id);

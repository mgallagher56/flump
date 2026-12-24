import type {
  BusinessCostDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
} from "@flump/api-contract";
import {
  BUSINESS_AMOUNT_WORD,
  BUSINESS_CONFIRM,
  BUSINESS_PAGE as COPY,
  businessCostLine,
  businessMonthLine,
  businessOwedLine,
  deleteBusinessCostTitle,
} from "@flump/copy/business";
import {
  businessCostTotals,
  businessPaymentTotals,
  groupBusinessCosts,
  isOwedBack,
} from "@flump/finance-engine/business-costs";
import type { BusinessCostRow } from "@flump/finance-engine/business-costs";
import { formatCurrency } from "@flump/format";
import { Briefcase, CalendarCheck, History, Plus } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleSection,
  ConfirmDialog,
  DataList,
  dataListRowLink,
  EmptyState,
  formatDate,
  HeroFigure,
  Icon,
  InlineAlert,
  PageBody,
  PageHeader,
  PageSection,
} from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { lazy, Suspense, useState } from "react";
import type { FC } from "react";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import type { SaveState } from "~/hooks/useIntentSave";
import type { BusinessSave } from "../../business";
import { BusinessNameDialog } from "../BusinessNameDialog/BusinessNameDialog";
import { BusinessPayments } from "../BusinessPayments/BusinessPayments";
import { BusinessRepayDialog } from "../BusinessRepayDialog/BusinessRepayDialog";
import { rowButton, rowLine } from "./BusinessView.styles";

/** Loaded on first open: its fields stay out of the page's first load. */
const BusinessCostDialog = lazy(async () => {
  const dialog = await import("../BusinessCostDialog/BusinessCostDialog");
  return { default: dialog.BusinessCostDialog };
});

/** Loaded on first open: its receipt part stays out of the page's first load. */
const BusinessPaymentDialog = lazy(async () => {
  const dialog = await import("../BusinessPaymentDialog/BusinessPaymentDialog");
  return { default: dialog.BusinessPaymentDialog };
});

export interface BusinessViewProps extends BusinessOverviewResponse {
  /** Today in London, "YYYY-MM-DD". */
  today: string;
  /** The person's own currency. */
  currency: string;
  state: SaveState;
  save: (request: BusinessSave) => void;
}

/**
 * What is open over the page. `form` names this opening, so each starts from what is saved.
 * `version` is the one an edit sends: a change made on another device meanwhile is refused, not
 * overwritten. A first name has none.
 */
type Open =
  | { kind: "name"; form: string; name: string | null; version: string | undefined }
  | { kind: "new-cost"; form: string }
  | { kind: "cost"; form: string; cost: BusinessCostDto; version: string }
  | { kind: "delete-cost"; cost: BusinessCostDto }
  | { kind: "new-payment"; form: string }
  | { kind: "payment"; form: string; payment: BusinessPaymentDto; version: string }
  | { kind: "delete-payment"; payment: BusinessPaymentDto }
  | { kind: "repay"; form: string };

type Add = "add-cost" | "add-payment";
const newKeys = () => ({ "add-cost": crypto.randomUUID(), "add-payment": crypto.randomUUID() });
const newForm = () => crypto.randomUUID();

/** The last one there was, so a dialog keeps its words while it fades out. */
function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) {
    setLast(value);
  }
  return value ?? last;
}

const NOUN = { one: "cost", other: "costs" };

/** `/app/business`: what the company pays for and what that comes to, and what has been paid. */
export const BusinessView: FC<BusinessViewProps> = ({
  business,
  costs,
  payments,
  today,
  currency,
  state,
  save,
}) => {
  const [open, setOpen] = useState<Open | null>(null);
  const nameForm = useLast(open?.kind === "name" ? open : null);
  const costForm = useLast(open?.kind === "cost" || open?.kind === "new-cost" ? open : null);
  const deletingCost = useLast(open?.kind === "delete-cost" ? open : null);
  const paymentForm = useLast(
    open?.kind === "payment" || open?.kind === "new-payment" ? open : null,
  );
  const deletingPayment = useLast(open?.kind === "delete-payment" ? open : null);
  const repayForm = useLast(open?.kind === "repay" ? open : null);
  // Which form (null for the page itself) sent the last save: only that one closes when it lands,
  // or shows why it was refused. Each opening is a new object, so an older one never matches.
  const [sentFrom, setSentFrom] = useState<Open | null | undefined>(undefined);
  const [landed, setLanded] = useState(state.count);
  // The key the next new cost, and the next new payment, is sent with. It is kept, even from one
  // form to the next, until an answer says what became of it, so one whose answer was lost is never
  // added twice.
  const [addKeys, setAddKeys] = useState(newKeys);
  const [adding, setAdding] = useState<Add | null>(null);
  const [answers, setAnswers] = useState(state.answers);

  const openCost = open !== null && "cost" in open ? open.cost : undefined;
  const latestCost = costs.find((c) => c.id === openCost?.id);
  const openPayment = open !== null && "payment" in open ? open.payment : undefined;
  const latestPayment = payments.find((p) => p.id === openPayment?.id);
  const openRecord = openCost ?? openPayment;
  const latestRecord = latestCost ?? latestPayment;
  const latest = open?.kind === "name" ? business : latestRecord;

  const paid = businessPaymentTotals(payments);
  const money = (amount: number, other = currency) =>
    formatCurrency(amount, other, { fractionDigits: 2 });
  const owed = useLast(
    paid.owedCount > 0 ? businessOwedLine(money(paid.owedBack), paid.owedCount) : null,
  );

  const moveOn = (again: Open) => {
    setOpen(again);
    setSentFrom(again);
  };
  if (answers !== state.answers) {
    setAnswers(state.answers);
    setAdding(null);
    if (adding && (landed !== state.count || state.keyUsed)) {
      setAddKeys({ ...addKeys, [adding]: crypto.randomUUID() });
    }
  }
  if (landed !== state.count) {
    setLanded(state.count);
    setSentFrom(undefined);
    if (open !== null && sentFrom === open) {
      setOpen(null);
    }
  } else if (openRecord && !latestRecord) {
    // Deleted on another device. A refused edit is then said on the page. A delete did its job.
    setOpen(null);
    setSentFrom(
      sentFrom === open && (open?.kind === "cost" || open?.kind === "payment") ? null : undefined,
    );
  } else if (open?.kind === "repay" && paid.owedCount === 0) {
    // Nothing is left to mark, so a refusal is said on the page.
    setOpen(null);
    setSentFrom(sentFrom === open ? null : undefined);
  } else if (
    state.conflict &&
    open !== null &&
    "version" in open &&
    sentFrom === open &&
    latest?.updatedAt !== open.version
  ) {
    // Changed somewhere else: keep what was typed, and let the next save replace the latest.
    if (open.kind === "name") {
      // Undefined once the business itself is gone, so the next save starts it again.
      moveOn({ ...open, version: latest?.updatedAt });
    } else if (latest) {
      moveOn({ ...open, version: latest.updatedAt });
    }
  }

  const close = () => {
    // A form stays until its save is answered, so a refusal always has somewhere to be said.
    if (!state.saving) {
      setOpen(null);
    }
  };
  const send = (request: BusinessSave) => {
    // One at a time: a second would throw away the first one's answer.
    if (state.saving) {
      return;
    }
    setSentFrom(open);
    const { intent } = request;
    setAdding(intent === "add-cost" || intent === "add-payment" ? intent : null);
    save(request);
  };
  const error = sentFrom === open ? state.error : null;
  const stateIn: SaveState = { ...state, error };

  const totals = businessCostTotals(costs);
  const groups = groupBusinessCosts(costs, today);
  const nameIt = () =>
    setOpen({
      kind: "name",
      form: newForm(),
      name: business?.name ?? null,
      version: business?.updatedAt,
    });
  const addCost: PageAction = {
    id: "business-add-cost",
    label: COPY.addCost,
    icon: Plus,
    onSelect: () => setOpen({ kind: "new-cost", form: newForm() }),
  };
  const addPayment: PageAction = {
    id: "business-add-payment",
    label: COPY.addPayment,
    icon: Plus,
    onSelect: () => setOpen({ kind: "new-payment", form: newForm() }),
  };

  const rowOf = (row: BusinessCostRow<BusinessCostDto>): DataListItem => {
    const { cost, amount } = row;
    const line = businessCostLine(row, { money, date: formatDate });
    return {
      id: cost.id,
      label: (
        <button
          data-focus-managed=""
          className={cx(rowButton(), dataListRowLink())}
          type="button"
          onClick={() => setOpen({ kind: "cost", form: newForm(), cost, version: cost.updatedAt })}
        >
          {cost.name}
        </button>
      ),
      secondary: line ? <span className={rowLine()}>{line}</span> : undefined,
      ...(amount === null
        ? { valueDisplay: COPY.varies }
        : { value: amount, valueProps: { currency, fractionDigits: 2 as const } }),
      valueSecondary: BUSINESS_AMOUNT_WORD[cost.frequency],
    };
  };
  const listOf = (rows: Array<BusinessCostRow<BusinessCostDto>>, label: string) => (
    <Card grain="standard">
      <DataList interactive items={rows.map(rowOf)} label={label} noun={NOUN} />
    </Card>
  );

  return (
    <PageBody>
      <PageHeader
        actions={
          business ? (
            <Button size="sm" variant="outline" onClick={nameIt}>
              {COPY.editName}
            </Button>
          ) : undefined
        }
        description={business ? COPY.description : undefined}
        pageActions={business ? [addPayment, addCost] : undefined}
        title={business?.name ?? COPY.title}
      />
      {error && open === null ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      {business ? (
        <>
          {totals.regular > 0 ? (
            <HeroFigure
              explain={`${COPY.yearExplain} ${COPY.record}`}
              id="business-year"
              label={COPY.yearTitle}
              subline={businessMonthLine(money(totals.aMonth), totals.regular)}
              value={totals.aYear}
              valueFormat={{ currency, fractionDigits: 2 }}
            />
          ) : null}
          <PageSection
            domain="budget"
            icon={Briefcase}
            id="business-costs"
            pageActions={[addCost]}
            title={COPY.activeTitle}
          >
            {groups.active.length > 0 ? (
              listOf(groups.active, COPY.activeTitle)
            ) : (
              <EmptyState
                description={COPY.noActiveDescription}
                headingLevel="h3"
                size="sm"
                title={COPY.noActiveTitle}
              />
            )}
          </PageSection>
          {groups.planned.length > 0 ? (
            <PageSection
              description={COPY.plannedDescription}
              domain="budget"
              icon={CalendarCheck}
              id="business-planned"
              title={COPY.plannedTitle}
            >
              {listOf(groups.planned, COPY.plannedTitle)}
            </PageSection>
          ) : null}
          <BusinessPayments
            addPayment={addPayment}
            currency={currency}
            money={money}
            notice={
              state.receiptError ? (
                <InlineAlert tone="danger">{state.receiptError}</InlineAlert>
              ) : state.receiptLimit ? (
                <PlusPrompt refused kind="receipts" />
              ) : null
            }
            payments={payments}
            today={today}
            onOpen={(payment) =>
              setOpen({ kind: "payment", form: newForm(), payment, version: payment.updatedAt })
            }
            onRepay={() => setOpen({ kind: "repay", form: newForm() })}
          />
          {groups.ended.length > 0 ? (
            <CollapsibleSection
              domain="budget"
              icon={History}
              id="business-ended"
              persistKey="business.ended"
              title={COPY.endedTitle}
            >
              {listOf(groups.ended, COPY.endedTitle)}
            </CollapsibleSection>
          ) : null}
        </>
      ) : (
        <EmptyState
          action={<Button onClick={nameIt}>{COPY.start}</Button>}
          description={COPY.emptyDescription}
          headingLevel="h2"
          icon={<Icon icon={Briefcase} size="lg" />}
          title={COPY.emptyTitle}
          tone="card"
        />
      )}

      <BusinessNameDialog
        formKey={nameForm?.form ?? ""}
        name={nameForm?.name ?? null}
        open={open?.kind === "name"}
        state={stateIn}
        onCancel={close}
        onSave={(name) =>
          open?.kind === "name" &&
          send({
            intent: "save-business",
            payload: { name },
            version: open.version,
          })
        }
      />
      {costForm ? (
        <Suspense fallback={null}>
          <BusinessCostDialog
            cost={costForm.kind === "cost" ? costForm.cost : "new"}
            currency={currency}
            formKey={costForm.form}
            open={open?.kind === "cost" || open?.kind === "new-cost"}
            state={stateIn}
            onCancel={close}
            onDelete={() => latestCost && setOpen({ kind: "delete-cost", cost: latestCost })}
            onSave={(payload) => {
              if (open?.kind === "cost") {
                send({ intent: "update-cost", id: open.cost.id, payload, version: open.version });
              } else if (open?.kind === "new-cost") {
                send({ intent: "add-cost", id: addKeys["add-cost"], payload });
              }
            }}
          />
        </Suspense>
      ) : null}
      <ConfirmDialog
        confirmLabel={BUSINESS_CONFIRM.delete}
        description={BUSINESS_CONFIRM.deleteDescription}
        error={error}
        id="business-delete-cost"
        open={open?.kind === "delete-cost"}
        pending={state.saving}
        scope="single"
        title={deleteBusinessCostTitle(deletingCost?.cost.name ?? "")}
        tone="danger"
        onConfirm={() => openCost && send({ intent: "delete-cost", id: openCost.id })}
        onOpenChange={(next) => !next && close()}
      />
      {paymentForm ? (
        <Suspense fallback={null}>
          <BusinessPaymentDialog
            costs={costs}
            currency={currency}
            formKey={paymentForm.form}
            open={open?.kind === "payment" || open?.kind === "new-payment"}
            payment={paymentForm.kind === "payment" ? paymentForm.payment : "new"}
            state={stateIn}
            today={today}
            onCancel={close}
            onDelete={() =>
              latestPayment && setOpen({ kind: "delete-payment", payment: latestPayment })
            }
            onSave={(payload, receipt) => {
              if (open?.kind === "payment") {
                const { payment, version } = open;
                send({ intent: "update-payment", id: payment.id, payload, version, receipt });
              } else if (open?.kind === "new-payment") {
                send({ intent: "add-payment", id: addKeys["add-payment"], payload, receipt });
              }
            }}
          />
        </Suspense>
      ) : null}
      <ConfirmDialog
        confirmLabel={BUSINESS_CONFIRM.deletePayment}
        description={BUSINESS_CONFIRM.deletePaymentDescription}
        error={error}
        id="business-delete-payment"
        open={open?.kind === "delete-payment"}
        pending={state.saving}
        scope="single"
        title={deleteBusinessCostTitle(deletingPayment?.payment.name ?? "")}
        tone="danger"
        onConfirm={() => openPayment && send({ intent: "delete-payment", id: openPayment.id })}
        onOpenChange={(next) => !next && close()}
      />
      <BusinessRepayDialog
        formKey={repayForm?.form ?? ""}
        open={open?.kind === "repay"}
        owed={owed ?? ""}
        state={stateIn}
        today={today}
        onCancel={close}
        onSave={(repaidOn) =>
          send({
            intent: "repay-payments",
            payload: {
              paymentIds: payments.filter(isOwedBack).map((p) => p.id),
              total: paid.owedBack,
              repaidOn,
            },
          })
        }
      />
    </PageBody>
  );
};

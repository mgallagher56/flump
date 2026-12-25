import type { BusinessDateDto, BusinessOverviewResponse } from "@flump/api-contract";
import { BUSINESS_CONFIRM, businessOwedLine, deleteBusinessCostTitle } from "@flump/copy/business";
import { BUSINESS_DATE_FORM, BUSINESS_MONEY_FORM } from "@flump/copy/businessMoney";
import { businessPaymentTotals, isOwedBack } from "@flump/finance-engine/business-costs";
import { ConfirmDialog } from "@repo/ui";
import { lazy, Suspense } from "react";
import type { FC } from "react";
import { addKey } from "../../addKeys";
import type { BusinessForms, BusinessRecordKind, OpenForm } from "../../useBusinessForms";
import { useLast } from "../../useLast";
import { BusinessNameDialog } from "../BusinessNameDialog/BusinessNameDialog";
import { BusinessRepayDialog } from "../BusinessRepayDialog/BusinessRepayDialog";

/* Each is loaded on first open: its fields stay out of the page's first load. */
const BusinessCostDialog = lazy(async () => {
  const dialog = await import("../BusinessCostDialog/BusinessCostDialog");
  return { default: dialog.BusinessCostDialog };
});
const BusinessPaymentDialog = lazy(async () => {
  const dialog = await import("../BusinessPaymentDialog/BusinessPaymentDialog");
  return { default: dialog.BusinessPaymentDialog };
});
const BusinessDateDialog = lazy(async () => {
  const dialog = await import("../BusinessDateDialog/BusinessDateDialog");
  return { default: dialog.BusinessDateDialog };
});
const BusinessDoneDialog = lazy(async () => {
  const dialog = await import("../BusinessDoneDialog/BusinessDoneDialog");
  return { default: dialog.BusinessDoneDialog };
});
const BusinessMoneyInDialog = lazy(async () => {
  const dialog = await import("../BusinessMoneyInDialog/BusinessMoneyInDialog");
  return { default: dialog.BusinessMoneyInDialog };
});
const BusinessBalanceDialog = lazy(async () => {
  const dialog = await import("../BusinessBalanceDialog/BusinessBalanceDialog");
  return { default: dialog.BusinessBalanceDialog };
});

export interface BusinessDialogsProps extends BusinessOverviewResponse {
  forms: BusinessForms;
  /** Today in London, "YYYY-MM-DD". */
  today: string;
  /** The person's own currency. */
  currency: string;
  /** Writes an amount in the person's own currency. */
  money: (amount: number) => string;
}

const DELETE: Record<BusinessRecordKind, { label: string; description: string }> = {
  cost: { label: BUSINESS_CONFIRM.delete, description: BUSINESS_CONFIRM.deleteDescription },
  payment: {
    label: BUSINESS_CONFIRM.deletePayment,
    description: BUSINESS_CONFIRM.deletePaymentDescription,
  },
  date: { label: BUSINESS_DATE_FORM.delete, description: BUSINESS_DATE_FORM.deleteDescription },
  "money-in": {
    label: BUSINESS_MONEY_FORM.delete,
    description: BUSINESS_MONEY_FORM.deleteDescription,
  },
};

type RecordForm = Extract<OpenForm, { kind: "new" | "edit" }>;

const kindOf = (form: RecordForm): BusinessRecordKind =>
  form.kind === "new" ? form.of : form.record.of;

/** The open form if it adds or changes this kind of record. */
const formOf = (open: OpenForm | null, of: BusinessRecordKind): RecordForm | null =>
  (open?.kind === "new" || open?.kind === "edit") && kindOf(open) === of ? open : null;

/** Every form and question that opens over a page of the business. */
export const BusinessDialogs: FC<BusinessDialogsProps> = ({
  forms,
  costs,
  payments,
  dates,
  today,
  currency,
  money,
}) => {
  const { open, state, error, close, send, latestOf, remove } = forms;
  const costForm = useLast(formOf(open, "cost"));
  const paymentForm = useLast(formOf(open, "payment"));
  const dateForm = useLast(formOf(open, "date"));
  const moneyInForm = useLast(formOf(open, "money-in"));
  const nameForm = useLast(open?.kind === "name" ? open : null);
  const balanceForm = useLast(open?.kind === "balance" ? open : null);
  const doneForm = useLast(open?.kind === "done" ? open : null);
  // A deadline's forms send parts of it that they do not show, so those come from the latest.
  const latestDate = (item: BusinessDateDto) => dates.find(({ id }) => id === item.id) ?? item;
  const editedDate = useLast(
    open?.kind === "edit" && open.record.of === "date" ? latestDate(open.record.item) : null,
  );
  const metDate = useLast(open?.kind === "done" ? latestDate(open.record.item) : null);
  const deleting = useLast(open?.kind === "delete" ? open.record : null);
  const deletingName = useLast(
    open?.kind === "delete" ? (latestOf(open.record) ?? open.record.item).name : null,
  );
  const repayForm = useLast(open?.kind === "repay" ? open : null);
  const paid = businessPaymentTotals(payments);
  const owed = useLast(
    paid.owedCount > 0 ? businessOwedLine(money(paid.owedBack), paid.owedCount) : null,
  );

  const isOpen = (of: BusinessRecordKind) => formOf(open, of) !== null;
  const common = { state, onCancel: close };
  /** Asks before the record in the open form is deleted. */
  const askToDelete = () => {
    if (open?.kind === "edit" && latestOf(open.record)) {
      remove(open.record);
    }
  };
  /** Saves the open record's form: a change to it, or a new one. */
  const sendRecord = (
    of: BusinessRecordKind,
    payload: object,
    receipt?: File | "remove" | null,
  ) => {
    if (open?.kind === "edit") {
      const { record, version } = open;
      send({ intent: `update-${of}`, id: record.item.id, payload, version, receipt });
    } else if (open?.kind === "new") {
      send({ intent: `add-${of}`, id: addKey(`add-${of}`), payload, receipt });
    }
  };

  return (
    <>
      <BusinessNameDialog
        {...common}
        formKey={nameForm?.form ?? ""}
        name={nameForm?.name ?? null}
        open={open?.kind === "name"}
        onSave={(name) =>
          open?.kind === "name" &&
          send({ intent: "save-business", payload: { name }, version: open.version })
        }
      />
      <Suspense fallback={null}>
        {costForm ? (
          <BusinessCostDialog
            {...common}
            cost={
              costForm.kind === "edit" && costForm.record.of === "cost"
                ? costForm.record.item
                : "new"
            }
            currency={currency}
            formKey={costForm.form}
            open={isOpen("cost")}
            onDelete={askToDelete}
            onSave={(payload) => sendRecord("cost", payload)}
          />
        ) : null}
      </Suspense>
      <Suspense fallback={null}>
        {paymentForm ? (
          <BusinessPaymentDialog
            {...common}
            costs={costs}
            currency={currency}
            formKey={paymentForm.form}
            open={isOpen("payment")}
            payment={
              paymentForm.kind === "edit" && paymentForm.record.of === "payment"
                ? paymentForm.record.item
                : "new"
            }
            today={today}
            onDelete={askToDelete}
            onSave={(payload, receipt) => sendRecord("payment", payload, receipt)}
          />
        ) : null}
      </Suspense>
      <Suspense fallback={null}>
        {dateForm ? (
          <BusinessDateDialog
            {...common}
            date={dateForm.kind === "edit" && editedDate ? editedDate : "new"}
            formKey={dateForm.form}
            open={isOpen("date")}
            starter={dateForm.kind === "new" ? dateForm.starter : undefined}
            onDelete={askToDelete}
            onSave={(payload) => sendRecord("date", payload)}
          />
        ) : null}
      </Suspense>
      <Suspense fallback={null}>
        {doneForm && metDate ? (
          <BusinessDoneDialog
            {...common}
            date={metDate}
            formKey={doneForm.form}
            open={open?.kind === "done"}
            today={today}
            onSave={(payload) =>
              open?.kind === "done" &&
              send({
                intent: "update-date",
                id: open.record.item.id,
                payload,
                version: open.version,
              })
            }
          />
        ) : null}
      </Suspense>
      <Suspense fallback={null}>
        {moneyInForm ? (
          <BusinessMoneyInDialog
            {...common}
            formKey={moneyInForm.form}
            moneyIn={
              moneyInForm.kind === "edit" && moneyInForm.record.of === "money-in"
                ? moneyInForm.record.item
                : "new"
            }
            open={isOpen("money-in")}
            today={today}
            onDelete={askToDelete}
            onSave={(payload) => sendRecord("money-in", payload)}
          />
        ) : null}
      </Suspense>
      <Suspense fallback={null}>
        {balanceForm ? (
          <BusinessBalanceDialog
            {...common}
            balance={balanceForm.balance}
            formKey={balanceForm.form}
            open={open?.kind === "balance"}
            today={today}
            onSave={(balance) =>
              open?.kind === "balance" &&
              send({ intent: "save-balance", payload: { balance }, version: open.version })
            }
          />
        ) : null}
      </Suspense>
      <ConfirmDialog
        confirmLabel={DELETE[deleting?.of ?? "cost"].label}
        description={DELETE[deleting?.of ?? "cost"].description}
        error={error}
        id={`business-delete-${deleting?.of ?? "cost"}`}
        open={open?.kind === "delete"}
        pending={state.saving}
        scope="single"
        title={deleteBusinessCostTitle(deletingName ?? "")}
        tone="danger"
        onConfirm={() =>
          open?.kind === "delete" &&
          send({ intent: `delete-${open.record.of}`, id: open.record.item.id })
        }
        onOpenChange={(next) => !next && close()}
      />
      <BusinessRepayDialog
        {...common}
        formKey={repayForm?.form ?? ""}
        open={open?.kind === "repay"}
        owed={owed ?? ""}
        today={today}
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
    </>
  );
};

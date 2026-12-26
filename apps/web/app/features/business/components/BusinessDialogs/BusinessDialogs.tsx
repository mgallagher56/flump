import type { BusinessDateDto, BusinessOverviewResponse } from "@flump/api-contract";
import { BUSINESS_CONFIRM, businessOwedLine, deleteBusinessCostTitle } from "@flump/copy/business";
import { BUSINESS_DATE_FORM, BUSINESS_MONEY_FORM } from "@flump/copy/businessMoney";
import {
  BUSINESS_CLOSE,
  BUSINESS_HAND_OVER,
  BUSINESS_LEAVE,
  BUSINESS_PERSON_FORM,
  closeBusinessTitle,
  handOverTitle,
  removeBusinessPersonDescription,
  removeBusinessPersonTitle,
} from "@flump/copy/businessPeople";
import type { BusinessFaces } from "@flump/copy/businessPeople";
import { isOwedBack, owedByPerson } from "@flump/finance-engine/business-costs";
import { ConfirmDialog } from "@repo/ui";
import { lazy, Suspense } from "react";
import type { FC } from "react";
import { SignInAgainButton } from "~/components/structure/SignInAgainButton/SignInAgainButton";
import { BUSINESS_PEOPLE_PATH } from "~/features/sign-in/returnPaths";
import { addKey } from "../../addKeys";
import type { BusinessForms, BusinessRecordKind, OpenForm } from "../../useBusinessForms";
import { useLast } from "../../useLast";

/* Each is loaded on first open: its fields stay out of the page's first load. */
const BusinessNameDialog = lazy(async () => {
  const dialog = await import("../BusinessNameDialog/BusinessNameDialog");
  return { default: dialog.BusinessNameDialog };
});
const BusinessRepayDialog = lazy(async () => {
  const dialog = await import("../BusinessRepayDialog/BusinessRepayDialog");
  return { default: dialog.BusinessRepayDialog };
});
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
const BusinessPersonDialog = lazy(async () => {
  const dialog = await import("../BusinessPersonDialog/BusinessPersonDialog");
  return { default: dialog.BusinessPersonDialog };
});
const BusinessInviteDialog = lazy(async () => {
  const dialog = await import("../BusinessInviteDialog/BusinessInviteDialog");
  return { default: dialog.BusinessInviteDialog };
});

export interface BusinessDialogsProps extends Omit<BusinessOverviewResponse, "currency"> {
  faces: BusinessFaces;
  forms: BusinessForms;
  /** Today in London, "YYYY-MM-DD". */
  today: string;
  currency: string;
  /** Writes an amount in it. */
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
  person: { label: BUSINESS_PERSON_FORM.remove, description: "" },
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
  business,
  faces,
  costs,
  payments,
  dates,
  people,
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
  const repaying = open?.kind === "repay" ? open.memberId : undefined;
  const debt = owedByPerson(payments).find(({ memberId }) => memberId === repaying);
  const owed = useLast(debt ? businessOwedLine(money(debt.owedBack), debt.owedCount) : null);
  const personForm = useLast(formOf(open, "person"));
  const ownNameForm = useLast(open?.kind === "own-name" ? open : null);
  const invited = useLast(open?.kind === "invite" ? open.record.item : null);
  const nextOwner = useLast(open?.kind === "hand-over" ? open.record.item.name : null);
  const closing = useLast(open?.kind === "close" ? open.name : null);
  const signInAgain = state.signInAgain ? (
    <SignInAgainButton returnPath={BUSINESS_PEOPLE_PATH} />
  ) : undefined;
  const question = {
    error,
    errorAction: signInAgain,
    pending: state.saving,
    tone: "danger" as const,
    onOpenChange: (next: boolean) => !next && close(),
  };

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
      <Suspense fallback={null}>
        {nameForm ? (
          <BusinessNameDialog
            {...common}
            formKey={nameForm.form}
            name={nameForm.name}
            open={open?.kind === "name"}
            onSave={(name) =>
              open?.kind === "name" &&
              send({ intent: "save-business", payload: { name }, version: open.version })
            }
          />
        ) : null}
      </Suspense>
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
            faces={faces}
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
        description={
          deleting?.of === "person"
            ? removeBusinessPersonDescription(deleting.item.joinedAt !== null)
            : DELETE[deleting?.of ?? "cost"].description
        }
        error={error}
        id={`business-delete-${deleting?.of ?? "cost"}`}
        open={open?.kind === "delete"}
        pending={state.saving}
        scope="single"
        title={(deleting?.of === "person" ? removeBusinessPersonTitle : deleteBusinessCostTitle)(
          deletingName ?? "",
        )}
        tone="danger"
        onConfirm={() =>
          open?.kind === "delete" &&
          send({ intent: `delete-${open.record.of}`, id: open.record.item.id })
        }
        onOpenChange={(next) => !next && close()}
      />
      <Suspense fallback={null}>
        {repayForm ? (
          <BusinessRepayDialog
            {...common}
            formKey={repayForm.form}
            open={open?.kind === "repay"}
            owed={owed ?? ""}
            today={today}
            onSave={(repaidOn) =>
              debt &&
              send({
                intent: "repay-payments",
                payload: {
                  paymentIds: payments
                    .filter((p) => isOwedBack(p) && (p.paidByMemberId ?? null) === debt.memberId)
                    .map((p) => p.id),
                  total: debt.owedBack,
                  repaidOn,
                },
              })
            }
          />
        ) : null}
      </Suspense>
      <Suspense fallback={null}>
        {ownNameForm ? (
          <BusinessNameDialog
            {...common}
            formKey={ownNameForm.form}
            name={ownNameForm.name}
            of="owner"
            open={open?.kind === "own-name"}
            onSave={(ownerName) =>
              open?.kind === "own-name" &&
              business &&
              send({
                intent: "save-business",
                payload: { name: business.name, ownerName },
                version: open.version,
              })
            }
          />
        ) : null}
      </Suspense>
      <Suspense fallback={null}>
        {personForm ? (
          <BusinessPersonDialog
            {...common}
            formKey={personForm.form}
            open={isOpen("person")}
            person={
              personForm.kind === "edit" && personForm.record.of === "person"
                ? personForm.record.item
                : "new"
            }
            onDelete={askToDelete}
            onSave={(payload) => sendRecord("person", payload)}
          />
        ) : null}
      </Suspense>
      <Suspense fallback={null}>
        {invited ? (
          <BusinessInviteDialog
            open={open?.kind === "invite"}
            person={people.find(({ id }) => id === invited.id) ?? invited}
            onClose={close}
          />
        ) : null}
      </Suspense>
      <ConfirmDialog
        {...question}
        confirmLabel={BUSINESS_HAND_OVER.confirm}
        description={BUSINESS_HAND_OVER.description}
        id="business-hand-over"
        open={open?.kind === "hand-over"}
        scope="bulk"
        title={handOverTitle(nextOwner ?? "")}
        onConfirm={() =>
          open?.kind === "hand-over" && send({ intent: "hand-over", id: open.record.item.id })
        }
      />
      <ConfirmDialog
        {...question}
        confirmLabel={BUSINESS_LEAVE.confirm}
        description={BUSINESS_LEAVE.description}
        id="business-leave"
        open={open?.kind === "leave"}
        scope="bulk"
        title={BUSINESS_LEAVE.confirmTitle}
        onConfirm={() => open?.kind === "leave" && send({ intent: "leave-business" })}
      />
      <ConfirmDialog
        {...question}
        confirmLabel={BUSINESS_CLOSE.confirm}
        description={BUSINESS_CLOSE.description}
        id="business-close"
        open={open?.kind === "close"}
        requireText={BUSINESS_CLOSE.phrase}
        scope="bulk"
        title={closeBusinessTitle(closing ?? "")}
        onConfirm={() =>
          open?.kind === "close" && send({ intent: "close-business", payload: { name: open.name } })
        }
      />
    </>
  );
};

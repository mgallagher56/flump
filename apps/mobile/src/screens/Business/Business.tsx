import type {
  BusinessCostDto,
  BusinessDateDto,
  BusinessMoneyInDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
  BusinessPersonDto,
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
  businessOwedLine,
  businessOwedWord,
  businessPaidLine,
  businessPaymentLine,
  businessRefusedLine,
  businessRepaidLine,
  deleteBusinessCostTitle,
} from "@flump/copy/business";
import {
  BUSINESS_DATE_FORM,
  BUSINESS_DATES,
  BUSINESS_MONEY,
  BUSINESS_MONEY_FORM,
} from "@flump/copy/businessMoney";
import type { BusinessDateStarter } from "@flump/copy/businessMoney";
import {
  BUSINESS_CLOSE,
  BUSINESS_HAND_OVER,
  BUSINESS_JOIN_PASTE,
  BUSINESS_LEAVE,
  BUSINESS_PEOPLE,
  BUSINESS_PERSON_FORM,
  BUSINESS_PERSON_GONE,
  businessPersonName,
  closeBusinessTitle,
  handOverTitle,
  removeBusinessPersonDescription,
  removeBusinessPersonTitle,
} from "@flump/copy/businessPeople";
import { BUSINESS_YEAR } from "@flump/copy/businessYear";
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
  owedByPerson,
} from "@flump/finance-engine/business-costs";
import type { BusinessCostRow } from "@flump/finance-engine/business-costs";
import { groupBusinessDates } from "@flump/finance-engine/business-money";
import { getUkCalendarDate } from "@flump/finance-engine/self-assessment";
import { displayCurrency, formatDate } from "@flump/format";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { BusinessBalanceForm } from "../../components/BusinessBalanceForm/BusinessBalanceForm";
import { BusinessConfirm } from "../../components/BusinessConfirm/BusinessConfirm";
import { BusinessCostForm } from "../../components/BusinessCostForm/BusinessCostForm";
import { BusinessDateForm } from "../../components/BusinessDateForm/BusinessDateForm";
import { BusinessDoneForm } from "../../components/BusinessDoneForm/BusinessDoneForm";
import type { BusinessInviteProps } from "../../components/BusinessInvite/BusinessInvite";
import { BusinessInvite } from "../../components/BusinessInvite/BusinessInvite";
import type { BusinessJoinProps } from "../../components/BusinessJoin/BusinessJoin";
import { BusinessJoin } from "../../components/BusinessJoin/BusinessJoin";
import { BusinessMoneyInForm } from "../../components/BusinessMoneyInForm/BusinessMoneyInForm";
import { BusinessNameForm } from "../../components/BusinessNameForm/BusinessNameForm";
import { BusinessPaymentForm } from "../../components/BusinessPaymentForm/BusinessPaymentForm";
import { BusinessPersonForm } from "../../components/BusinessPersonForm/BusinessPersonForm";
import { BusinessRepayForm } from "../../components/BusinessRepayForm/BusinessRepayForm";
import { BusinessYearForm } from "../../components/BusinessYearForm/BusinessYearForm";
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
import { useBusinessInvitations } from "../../data/businessInvitations";
import { useProfile } from "../../data/profile";
import { businessReceiptPath } from "../../data/receiptFiles";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useYearPack } from "../../features/account-data/useAccountData";
import { useReceiptNoticeShown } from "../../features/receipts/useReceiptNotice";
import type { ReceiptNotice } from "../../features/receipts/useReceiptNotice";
import { useReceiptPick } from "../../features/receipts/useReceiptPick";
import { usePageActions } from "../../navigation/pageActions";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { addKey, forgetAddKey } from "./addKeys";
import { BankBalance } from "./BankBalance";
import { createStyles } from "./Business.styles";
import { DateRows } from "./DateRows";
import { DatesPage } from "./DatesPage";
import { MoneyInPage } from "./MoneyInPage";
import { OwedBack } from "./OwedBack";
import { PeoplePage } from "./PeoplePage";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** The business's own pages: its Home, what it pays for, what has been paid, money in, dates and people. */
export type BusinessPageName = "home" | "costs" | "payments" | "money-in" | "dates" | "people";

export interface BusinessProps {
  page: BusinessPageName;
  /** Nothing here is held on the phone, so with no connection the page says so. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  webAppOrigin: string | null;
  onOpenPage: (page: BusinessPageName) => void;
  header?: (title: string) => ReactNode;
  /** A seam for the tests. */
  now?: () => Date;
}

/**
 * The sheet that is open. `version` is the one an edit sends, so a change made somewhere else
 * meanwhile is refused, not overwritten. A first name has none.
 */
type Open =
  | { kind: "name"; own: boolean; version: string | undefined }
  | { kind: "new-cost" }
  | { kind: "cost"; cost: BusinessCostDto; version: string }
  | { kind: "new-payment" }
  | { kind: "payment"; payment: BusinessPaymentDto; version: string }
  | { kind: "balance"; version: string }
  | { kind: "new-date"; starter?: BusinessDateStarter }
  | { kind: "date" | "done"; date: BusinessDateDto; version: string }
  | { kind: "new-money-in" }
  | { kind: "money-in"; moneyIn: BusinessMoneyInDto; version: string }
  | { kind: "year" }
  /** `owed` is what it said it would mark when it opened. `memberId` is null for the owner. */
  | { kind: "repay"; memberId: string | null; owed: string }
  | { kind: "own-name"; version: string }
  | { kind: "new-person" }
  | { kind: "person"; person: BusinessPersonDto; version: string }
  | { kind: "invite" | "hand-over"; person: BusinessPersonDto }
  | { kind: "leave" }
  | { kind: "close"; name: string }
  | { kind: "join" };

const DESCRIPTION: Readonly<Record<BusinessPageName, string>> = {
  home: COPY.description,
  costs: COPY.costsDescription,
  payments: COPY.paymentsDescription,
  "money-in": BUSINESS_MONEY.description,
  dates: BUSINESS_DATES.description,
  people: BUSINESS_PEOPLE.description,
};

/** Home is headed by the company's own name. */
const TITLE: Readonly<Partial<Record<BusinessPageName, string>>> = {
  costs: COPY.costsTitle,
  payments: COPY.paymentsTitle,
  "money-in": BUSINESS_MONEY.title,
  dates: BUSINESS_DATES.title,
  people: BUSINESS_PEOPLE.title,
};

/** Home shows the next few only: Costs has them all. */
const COMING_UP = 5;

const NEXT_DATES = 3;

/** A list of more keeps the rest behind a control. */
const VISIBLE_PAYMENTS = 8;

const REPAY = "repay-payments";

const SEEN_AFTERWARDS: ReadonlySet<BusinessChange["intent"]> = new Set([
  REPAY,
  "hand-over",
  "leave-business",
  "close-business",
]);

const OWNERS: ReadonlySet<Open["kind"]> = new Set([
  "own-name",
  "new-person",
  "person",
  "invite",
  "hand-over",
  "close",
]);

const isOfBusiness = (open: Open): boolean =>
  open.kind === "balance" ||
  open.kind === "own-name" ||
  open.kind === "leave" ||
  open.kind === "close" ||
  (open.kind === "name" && !open.own);

type RecordKind = "cost" | "payment" | "date" | "money-in" | "person";

const DELETE: Readonly<Record<RecordKind, { gone: string; label: string; question: string }>> = {
  cost: {
    gone: BUSINESS_PHONE.gone,
    label: BUSINESS_CONFIRM.delete,
    question: BUSINESS_CONFIRM.deleteDescription,
  },
  payment: {
    gone: BUSINESS_PHONE.paymentGone,
    label: BUSINESS_CONFIRM.deletePayment,
    question: BUSINESS_CONFIRM.deletePaymentDescription,
  },
  date: {
    gone: BUSINESS_PHONE.dateGone,
    label: BUSINESS_DATE_FORM.delete,
    question: BUSINESS_DATE_FORM.deleteDescription,
  },
  "money-in": {
    gone: BUSINESS_PHONE.moneyInGone,
    label: BUSINESS_MONEY_FORM.delete,
    question: BUSINESS_MONEY_FORM.deleteDescription,
  },
  person: {
    gone: BUSINESS_PERSON_GONE,
    label: BUSINESS_PERSON_FORM.remove,
    question: "",
  },
};

/** The record that is open, if one is. */
function recordIn(open: Open | null): { of: RecordKind; id: string; name: string } | null {
  switch (open?.kind) {
    case "cost":
      return { of: "cost", id: open.cost.id, name: open.cost.name };
    case "payment":
      return { of: "payment", id: open.payment.id, name: open.payment.name };
    case "date":
    case "done":
      return { of: "date", id: open.date.id, name: open.date.name };
    case "money-in":
      return { of: "money-in", id: open.moneyIn.id, name: open.moneyIn.name };
    case "person":
    case "invite":
    case "hand-over":
      return { of: "person", id: open.person.id, name: open.person.name };
    default:
      return null;
  }
}

function deletedBy(change: BusinessChange): string | null {
  switch (change.intent) {
    case "delete-cost":
    case "delete-payment":
    case "delete-date":
    case "delete-money-in":
    case "delete-person":
      return change.id;
    default:
      return null;
  }
}

/**
 * The pages under `/app/business` on the phone. One screen, as its forms open over any of them and
 * each is saved, refused and closed in the same way.
 */
export function Business({
  page,
  offline,
  onRetry,
  onSignOut,
  webAppOrigin,
  onOpenPage,
  header = () => null,
  now = () => new Date(),
}: BusinessProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { system, chosen } = useMotionPreference();
  const profile = useProfile();
  const query = useBusiness({ enabled: !offline });
  const change = useBusinessChanges();
  const yearPack = useYearPack();
  const sheetScroll = useRef<ScreenHandle>(null);
  const [open, setOpen] = useState<Open | null>(null);
  /** Asked over the open record. */
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signInAgain, setSignInAgain] = useState(false);
  /** What became of a form that closed by itself, said on the page. */
  const [gone, setGone] = useState<string | null>(null);
  const [receiptNotice, setReceiptNotice] = useState<ReceiptNotice | null>(null);
  const [toast, setToast] = useState<{ text: string; count: number } | null>(null);
  /** The record whose delete had no clear answer, or one of `SEEN_AFTERWARDS`. */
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
  const currency = data?.currency ?? profile.data?.currency ?? displayCurrency();

  const close = () => {
    setAsking(false);
    setError(null);
    setSignInAgain(false);
    setOpen(null);
  };
  const say = (text: string) => setToast((last) => ({ text, count: (last?.count ?? 0) + 1 }));
  const start = (next: Open) => {
    setGone(null);
    setToast(null);
    setUnsureOf(null);
    setError(null);
    setSignInAgain(false);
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
  const addMoneyIn = {
    id: "business-money-in",
    label: BUSINESS_MONEY.add,
    onPress: () => start({ kind: "new-money-in" }),
  };
  const addDate = {
    id: "business-date",
    label: BUSINESS_DATES.add,
    onPress: () => start({ kind: "new-date" }),
  };
  const addPerson = {
    id: "business-person",
    label: BUSINESS_PEOPLE.addTitle,
    onPress: () => start({ kind: "new-person" }),
  };
  const access = data?.access ?? { role: "owner" as const, memberId: null };
  const isOwner = access.role === "owner";
  // All on every page, as web's add button has, with the page's own first. They need a business.
  const adds = [addPayment, addCost, addMoneyIn, addDate];
  const own = {
    costs: addCost,
    "money-in": addMoneyIn,
    dates: addDate,
    people: isOwner ? addPerson : null,
    home: null,
    payments: null,
  }[page];
  usePageActions(!data?.business ? [] : own ? [own, ...adds.filter((add) => add !== own)] : adds);

  const openRecord = recordIn(open);
  if (open && data && !saving) {
    if (data.business && !isOwner && OWNERS.has(open.kind)) {
      // Handed over, here with the answer lost or somewhere else.
      close();
      if (open.kind === "hand-over") {
        say(BUSINESS_SAVED["hand-over"]);
      } else {
        setGone(businessRefusedLine(undefined, 403));
      }
    } else if (!data.business && isOfBusiness(open)) {
      close();
      if (unsureOf === "leave-business" || unsureOf === "close-business") {
        say(BUSINESS_SAVED[unsureOf]);
      } else {
        setGone(BUSINESS_PHONE.businessGone);
      }
    } else if (openRecord && !holds(data, openRecord.id)) {
      // Deleted somewhere else, or here with the answer lost: there is nothing left to change.
      close();
      if (unsureOf === openRecord.id) {
        say(BUSINESS_SAVED[`delete-${openRecord.of}`]);
      } else {
        setGone(DELETE[openRecord.of].gone);
      }
    } else if (open.kind === "invite" && hasJoined(data, open.person.id)) {
      close();
    } else if (open.kind === "close" && data.business && data.business.name !== open.name) {
      setOpen({ kind: "close", name: data.business.name });
    } else if (open.kind === "repay" && !debtTo(data, open.memberId)) {
      // Nothing is left to mark: it was marked somewhere else, or here with the answer lost.
      close();
      if (unsureOf === REPAY) {
        say(BUSINESS_SAVED[REPAY]);
      }
    }
  }

  const send = async (request: BusinessChange) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setSaving(true);
    setError(null);
    setSignInAgain(false);
    setReceiptNotice(null);
    const { outcome, latest } = await change(request);
    sending.current = false;
    if (
      "key" in request &&
      (outcome.status === "saved" || (outcome.status === "refused" && outcome.keyUsed))
    ) {
      forgetAddKey(request.intent);
    }
    if (!mounted.current) {
      return;
    }
    setSaving(false);
    const deleting = deletedBy(request);
    // A delete that finds nothing to delete has done its job.
    if (outcome.status === "saved" || (deleting && latest && !holds(latest, deleting))) {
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
    if (outcome.status === "failed" && (deleting || SEEN_AFTERWARDS.has(request.intent))) {
      setUnsureOf(deleting ?? request.intent);
    }
    if (
      request.intent === "repay-payments" &&
      outcome.status === "refused" &&
      open?.kind === "repay" &&
      latest &&
      !debtTo(latest, open.memberId)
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
    setSignInAgain(outcome.status === "sign-in-again");
    setError(
      {
        "sign-in-again": null,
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
  const dates = data?.dates ?? [];
  const paid = businessPaymentTotals(payments);
  const people = data?.people ?? [];
  const faces = { ownerName: data?.business?.ownerName ?? null, people, memberId: access.memberId };
  const nameOf = (memberId: string | null) => businessPersonName(memberId, faces);

  const form = {
    offline,
    saving,
    error,
    onInvalid: () => sheetScroll.current?.scrollToTop(),
    onCancel: close,
  };
  const question = { offline, saving, error, signInAgain, onCancel: close };
  // A deadline's forms send parts of it that they do not show, so those come from the latest.
  const latestDate = (date: BusinessDateDto) => dates.find((d) => d.id === date.id) ?? date;
  const openForm = () => {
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
                faces={faces}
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
      case "balance":
        return (
          <BusinessBalanceForm
            balance={data?.business?.balance ?? null}
            currency={currency}
            today={today}
            {...form}
            onSave={(balance) =>
              void send({ intent: "save-balance", body: { balance }, version: open.version })
            }
          />
        );
      case "new-date":
      case "date":
        return (
          <BusinessDateForm
            date={open.kind === "date" ? latestDate(open.date) : null}
            starter={open.kind === "new-date" ? open.starter : undefined}
            {...form}
            onSave={(body) =>
              void send(
                open.kind === "date"
                  ? { intent: "update-date", id: open.date.id, body, version: open.version }
                  : { intent: "add-date", body, key: addKey("add-date") },
              )
            }
            onDelete={() => setAsking(true)}
          />
        );
      case "done":
        return (
          <BusinessDoneForm
            date={latestDate(open.date)}
            today={today}
            {...form}
            onSave={(body) =>
              void send({
                intent: "update-date",
                id: open.date.id,
                body,
                version: open.version,
              })
            }
          />
        );
      case "new-money-in":
      case "money-in":
        return (
          <BusinessMoneyInForm
            moneyIn={open.kind === "money-in" ? open.moneyIn : null}
            currency={currency}
            today={today}
            {...form}
            onSave={(body) =>
              void send(
                open.kind === "money-in"
                  ? { intent: "update-money-in", id: open.moneyIn.id, body, version: open.version }
                  : { intent: "add-money-in", body, key: addKey("add-money-in") },
              )
            }
            onDelete={() => setAsking(true)}
          />
        );
      case "year":
        return (
          <BusinessYearForm
            payments={payments}
            moneyIn={data?.moneyIn ?? []}
            today={today}
            money={money}
            state={yearPack.state}
            asked={yearPack.asked}
            offline={offline || !yearPack.available}
            onDownload={yearPack.download}
            onInvalid={form.onInvalid}
            onCancel={close}
          />
        );
      case "own-name":
        return (
          <BusinessNameForm
            of="owner"
            name={faces.ownerName}
            offline={offline}
            saving={saving}
            error={error}
            onSave={(ownerName) =>
              data?.business &&
              void send({
                intent: "save-business",
                body: { name: data.business.name, ownerName },
                version: open.version,
              })
            }
            onCancel={close}
          />
        );
      case "new-person":
      case "person":
        return (
          <BusinessPersonForm
            person={open.kind === "person" ? open.person : null}
            {...form}
            onSave={(body) =>
              void send(
                open.kind === "person"
                  ? { intent: "update-person", id: open.person.id, body, version: open.version }
                  : { intent: "add-person", body, key: addKey("add-person") },
              )
            }
            onDelete={() => setAsking(true)}
          />
        );
      case "invite":
        return (
          <Invite
            person={people.find(({ id }) => id === open.person.id) ?? open.person}
            webAppOrigin={webAppOrigin}
            offline={offline}
            onClose={close}
          />
        );
      case "join":
        return (
          <Join
            offline={offline}
            onJoined={() => {
              setOpen((form) => (form?.kind === "join" ? null : form));
              say(BUSINESS_SAVED["join-business"]);
            }}
            onCancel={close}
          />
        );
      case "hand-over":
        return (
          <BusinessConfirm
            title={handOverTitle(open.person.name)}
            description={BUSINESS_HAND_OVER.description}
            confirmLabel={BUSINESS_HAND_OVER.confirm}
            {...question}
            onConfirm={() => void send({ intent: "hand-over", id: open.person.id })}
            testID="business-hand-over"
          />
        );
      case "leave":
        return (
          <BusinessConfirm
            title={BUSINESS_LEAVE.confirmTitle}
            description={BUSINESS_LEAVE.description}
            confirmLabel={BUSINESS_LEAVE.confirm}
            {...question}
            onConfirm={() => void send({ intent: "leave-business" })}
            testID="business-leave"
          />
        );
      case "close":
        return (
          <BusinessConfirm
            key={open.name}
            title={closeBusinessTitle(open.name)}
            description={BUSINESS_CLOSE.description}
            confirmLabel={BUSINESS_CLOSE.confirm}
            phrase={BUSINESS_CLOSE.phrase}
            {...question}
            onConfirm={() => void send({ intent: "close-business", body: { name: open.name } })}
            testID="business-close"
          />
        );
      case "repay": {
        const debt = data && debtTo(data, open.memberId);
        return (
          <BusinessRepayForm
            owed={debt ? businessOwedLine(money(debt.owedBack), debt.owedCount) : open.owed}
            today={today}
            offline={offline}
            saving={saving}
            error={error}
            onSave={(repaidOn) =>
              debt &&
              void send({
                intent: "repay-payments",
                body: {
                  paymentIds: payments
                    .filter((p) => isOwedBack(p) && (p.paidByMemberId ?? null) === debt.memberId)
                    .map((p) => p.id),
                  total: debt.owedBack,
                  repaidOn,
                },
              })
            }
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onCancel={close}
          />
        );
      }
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
          ? businessOwedWord(nameOf(payment.paidByMemberId ?? null))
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
  const dateRows = {
    today,
    onOpen: (date: BusinessDateDto) => start({ kind: "date", date, version: date.updatedAt }),
    onDone: (date: BusinessDateDto) => start({ kind: "done", date, version: date.updatedAt }),
  };
  const { passed, ahead } = groupBusinessDates(dates, today);
  const nextDates = [...passed, ...ahead].slice(0, NEXT_DATES);
  const olderPayments = payments.slice(VISIBLE_PAYMENTS);

  const noActiveCosts = (
    <EmptyState
      title={COPY.noActiveTitle}
      description={COPY.noActiveDescription}
      testID="business-no-costs"
    />
  );
  const owedBack = (
    <OwedBack
      payments={payments}
      money={money}
      shared={people.length > 0}
      nameOf={nameOf}
      onRepay={({ memberId, owedBack: amount, owedCount }) =>
        start({ kind: "repay", memberId, owed: businessOwedLine(money(amount), owedCount) })
      }
    />
  );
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
              onPress: () => start({ kind: "name", own: true, version: undefined }),
            },
            {
              label: BUSINESS_JOIN_PASTE.open,
              testID: "business-join-open",
              onPress: () => start({ kind: "join" }),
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
            <View style={styles.section}>
              <SectionHeader
                title={BUSINESS_DATES.title}
                description={nextDates.length > 0 ? undefined : BUSINESS_DATES.description}
                tile={{ name: "calendar-days", tone: "rose" }}
                testID="business-next-dates"
              />
              {nextDates.length > 0 ? <DateRows {...dateRows} dates={nextDates} /> : null}
              <Button
                label={BUSINESS_PHONE.allDates}
                variant="ghost"
                testID="business-see-dates"
                onPress={() => onOpenPage("dates")}
              />
            </View>
            <BankBalance
              data={data}
              today={today}
              money={money}
              onType={() => start({ kind: "balance", version: business.updatedAt })}
              onSeeMoneyIn={() => onOpenPage("money-in")}
            />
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
            {payments.length + data.moneyIn.length > 0 ? (
              <View style={styles.section}>
                <SectionHeader
                  title={BUSINESS_YEAR.title}
                  description={BUSINESS_YEAR.description}
                  tile={{ name: "download", tone: "rose" }}
                  testID="business-accountant"
                />
                <Button
                  label={BUSINESS_YEAR.open}
                  variant="secondary"
                  testID="business-year-open"
                  onPress={() => start({ kind: "year" })}
                />
              </View>
            ) : null}
            {access.role === "bookkeeper" ? null : (
              <Button
                label={COPY.editName}
                variant="secondary"
                testID="business-edit-name"
                onPress={() => start({ kind: "name", own: isOwner, version: business.updatedAt })}
              />
            )}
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
        {page === "money-in" ? (
          <MoneyInPage
            moneyIn={data.moneyIn}
            payments={payments}
            today={today}
            money={money}
            onAdd={addMoneyIn.onPress}
            onOpen={(moneyIn) => start({ kind: "money-in", moneyIn, version: moneyIn.updatedAt })}
          />
        ) : null}
        {page === "dates" ? (
          <DatesPage
            {...dateRows}
            dates={dates}
            onAdd={addDate.onPress}
            onStart={(starter) => start({ kind: "new-date", starter })}
          />
        ) : null}
        {page === "people" ? (
          <PeoplePage
            faces={faces}
            people={people}
            isOwner={isOwner}
            onAdd={addPerson.onPress}
            onOpen={(person) => start({ kind: "person", person, version: person.updatedAt })}
            onInvite={(person) => start({ kind: "invite", person })}
            onHandOver={(person) =>
              start(
                business.ownerName
                  ? { kind: "hand-over", person }
                  : { kind: "own-name", version: business.updatedAt },
              )
            }
            onOwnName={() => start({ kind: "own-name", version: business.updatedAt })}
            onLeave={() => start({ kind: "leave" })}
            onClose={() => start({ kind: "close", name: business.name })}
          />
        ) : null}
      </>
    );
  };

  return (
    <Screen
      edges={EDGES}
      testID="business"
      ref={pageRef}
      onRefresh={() => query.refetch()}
      refreshPaused={data === undefined || offline}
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
            {openForm()}
          </Screen>
        ) : null}
        <ConfirmDialog
          visible={asking && openRecord !== null}
          title={(open?.kind === "person" ? removeBusinessPersonTitle : deleteBusinessCostTitle)(
            openRecord?.name ?? "",
          )}
          message={
            open?.kind === "person"
              ? removeBusinessPersonDescription(open.person.joinedAt !== null)
              : DELETE[openRecord?.of ?? "cost"].question
          }
          confirmLabel={DELETE[openRecord?.of ?? "cost"].label}
          onConfirm={() => {
            setAsking(false);
            if (openRecord) {
              void send({ intent: `delete-${openRecord.of}`, id: openRecord.id });
            }
          }}
          onCancel={() => setAsking(false)}
        />
      </SheetModal>
    </Screen>
  );
}

function Invite(props: Omit<BusinessInviteProps, "writes">) {
  return <BusinessInvite {...props} writes={useBusinessInvitations()} />;
}

function Join({
  onJoined,
  ...props
}: Omit<BusinessJoinProps, "writes"> & { onJoined: () => void }) {
  return <BusinessJoin {...props} writes={useBusinessInvitations(onJoined)} />;
}

const debtTo = ({ payments }: BusinessOverviewResponse, memberId: string | null) =>
  owedByPerson(payments).find((debt) => debt.memberId === memberId);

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
  if (form?.kind === "person") {
    const person = latest?.people.find((p) => p.id === form.person.id);
    return person ? { ...form, person, version: person.updatedAt } : form;
  }
  if (form?.kind === "balance" || form?.kind === "own-name") {
    const version = latest?.business?.updatedAt;
    return version ? { ...form, version } : form;
  }
  if (form?.kind === "date" || form?.kind === "done") {
    const date = latest?.dates.find((d) => d.id === form.date.id);
    return date ? { ...form, date, version: date.updatedAt } : form;
  }
  if (form?.kind === "money-in") {
    const moneyIn = latest?.moneyIn.find((m) => m.id === form.moneyIn.id);
    return moneyIn ? { ...form, moneyIn, version: moneyIn.updatedAt } : form;
  }
  const cost = form?.kind === "cost" && latest?.costs.find((c) => c.id === form.cost.id);
  return cost ? { kind: "cost", cost, version: cost.updatedAt } : form;
}

const hasJoined = ({ people }: BusinessOverviewResponse, id: string): boolean =>
  people.some((person) => person.id === id && person.joinedAt !== null);

/** Whether a record is still there. */
const holds = (
  { costs, payments, dates, moneyIn, people }: BusinessOverviewResponse,
  id: string,
): boolean =>
  [costs, payments, dates, moneyIn, people].some((list) => list.some((r) => r.id === id));

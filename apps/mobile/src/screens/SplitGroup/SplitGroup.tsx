import type { SplitActivityDto, SplitCostDto, SplitPersonDto } from "@flump/api-contract";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import {
  activityLine,
  BALANCE_WORDS,
  deletePaymentLabel,
  deletePaymentTitle,
  deleteTitle,
  groupTotalLine,
  leaveGroupTitle,
  markPaidLabel,
  moneyIn,
  NOT_IN_IT,
  originalLine,
  paidByLine,
  paidLine,
  paysLine,
  putBackLabel,
  removePersonTitle,
  SPLIT_CONFIRM,
  SPLIT_COST_FORM,
  SPLIT_COSTS_PAGE,
  SPLIT_GROUP_PAGE as COPY,
  SPLIT_PHONE,
  SPLIT_SAVED,
  splitPersonName,
  yourCostLine,
  yourPartLine,
} from "@flump/copy/splitCosts";
import { getUkCalendarDate } from "@flump/finance-engine/self-assessment";
import { groupChanges, groupStanding } from "@flump/finance-engine/split-costs";
import { formatDate } from "@flump/format";
import * as Crypto from "expo-crypto";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { SplitCostForm } from "../../components/SplitCostForm/SplitCostForm";
import { SplitEditGroupForm } from "../../components/SplitEditGroupForm/SplitEditGroupForm";
import { SplitPaymentForm } from "../../components/SplitPaymentForm/SplitPaymentForm";
import type { SplitPaymentDraft } from "../../components/SplitPaymentForm/SplitPaymentForm";
import { SplitPersonForm } from "../../components/SplitPersonForm/SplitPersonForm";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { isGroupGone, useSplitGroup, useSplitGroupChanges } from "../../data/splitCosts";
import type { SplitChange, SplitGroupRead } from "../../data/splitCosts";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { createStyles } from "./SplitGroup.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** The costs shown before "Show older costs". */
const NEWEST_COSTS = 20;

export interface SplitGroupProps {
  /** The group's id, from the route. */
  id: string;
  /** Nothing here is kept on the phone yet, so offline it says so and sends nothing. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** Back to the list: after leaving, or when the group is not there. */
  onOpenList: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * One group, as web's `/app/split-costs/:group`: where the reader stands, how to settle up, every
 * cost, the people, the payments and what has changed.
 */
export function SplitGroup({
  id,
  offline,
  onRetry,
  onSignOut,
  onOpenList,
  now = () => new Date(),
}: SplitGroupProps) {
  const query = useSplitGroup(id, { enabled: !offline });
  const scroll = useRef<ScreenHandle>(null);
  const loading = query.data === undefined && query.error === null;
  const skeleton = useDelayedLoading(loading && !offline);
  if (offline) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  // Even with the group still held: once it is gone, nothing on its page is true any more.
  if (isGroupGone(query.error)) {
    return (
      <Screen edges={EDGES} testID="split-group">
        <EmptyState
          title={SPLIT_PHONE.goneTitle}
          description={SPLIT_PHONE.goneBody}
          actions={[
            { label: SPLIT_COSTS_PAGE.back, testID: "split-group-gone-back", onPress: onOpenList },
          ]}
          testID="split-group-gone"
        />
      </Screen>
    );
  }
  if (query.data === undefined) {
    return (
      <Screen edges={EDGES} testID="split-group">
        {query.error !== null ? (
          <ErrorState
            heading={SPLIT_PHONE.groupErrorTitle}
            body={SPLIT_PHONE.loadErrorBody}
            testID="split-group-error"
            retryTestID="split-group-retry"
            onRetry={() => void query.refetch()}
          />
        ) : skeleton ? (
          <Skeleton label={SPLIT_PHONE.loadingGroup} testID="split-group-loading" />
        ) : null}
      </Screen>
    );
  }
  return (
    <Screen edges={EDGES} testID="split-group" ref={scroll} onRefresh={() => query.refetch()}>
      <GroupPage
        read={query.data}
        now={now}
        onLeft={onOpenList}
        onScrollTop={() => scroll.current?.scrollToTop()}
      />
    </Screen>
  );
}

/**
 * What is open over the page: a sheet, or a question. Costs, people and payments are held by id.
 * `form` is the version an edit started from: the save sends it, so a change somebody else makes
 * meanwhile is never overwritten.
 */
type Open =
  | { kind: "add-cost"; newId: string }
  | { kind: "edit-cost"; id: string; form: string }
  | { kind: "add-person"; newId: string }
  | { kind: "edit-person"; id: string; form: string }
  | { kind: "group"; form: string }
  | { kind: "payment"; draft: SplitPaymentDraft; newId: string }
  | { kind: "leave" }
  | { kind: "delete-payment"; id: string };

type Question = "delete-cost" | "remove-person";

interface Message {
  text: string;
  count: number;
}

const newCost = (): Open => ({ kind: "add-cost", newId: Crypto.randomUUID() });

function GroupPage({
  read,
  now,
  onLeft,
  onScrollTop,
}: {
  read: SplitGroupRead;
  now: () => Date;
  onLeft: () => void;
  onScrollTop: () => void;
}) {
  const { group, activity } = read;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { system, chosen } = useMotionPreference();
  const change = useSplitGroupChanges(group.id);
  const sheetScroll = useRef<ScreenHandle>(null);
  const [open, setOpen] = useState<Open | null>(null);
  /** Asked over the open sheet, whose cost or person it is about. */
  const [asking, setAsking] = useState<Question | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<Message | null>(null);
  /** The open form was refused as somebody had changed the same thing: it starts again from that. */
  const [outOfDate, setOutOfDate] = useState(false);
  // One save at a time, also between a press and the next render.
  const sending = useRef(false);

  const byId = new Map(group.people.map((p) => [p.id, p]));
  const openCost =
    open?.kind === "edit-cost" ? group.costs.find((c) => c.id === open.id) : undefined;
  const openPerson = open?.kind === "edit-person" ? byId.get(open.id) : undefined;
  const openPayment =
    open?.kind === "delete-payment" ? group.payments.find((p) => p.id === open.id) : undefined;
  const isGone =
    (open?.kind === "edit-cost" && !openCost) ||
    (open?.kind === "edit-person" && !openPerson) ||
    (open?.kind === "delete-payment" && !openPayment);
  // A payment has no edit: one that was saved by a try whose answer was lost is put right from the
  // page, so its form closes.
  const isRecorded =
    open?.kind === "payment" && error !== null && group.payments.some((p) => p.id === open.newId);
  const version = open?.kind === "group" ? group.updatedAt : (openCost ?? openPerson)?.updatedAt;
  if (!saving && (isGone || isRecorded)) {
    // Deleted by somebody else, or saved already. What was refused is then said on the page.
    setOpen(null);
    setAsking(null);
  } else if (outOfDate && open !== null && "form" in open && version && version !== open.form) {
    // Only once the latest is here, so the form never holds old details under the new version.
    setOutOfDate(false);
    setOpen({ ...open, form: version });
  }

  const start = (next: Open) => {
    setError(null);
    setToast(null);
    setOutOfDate(false);
    setOpen(next);
  };
  const close = () => {
    setError(null);
    setAsking(null);
    setOpen(null);
  };

  /** One at a time. The sheet stays as it is until the answer, and only `next` decides what follows. */
  const send = async (request: SplitChange, next: Open | null = null) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setSaving(true);
    setError(null);
    setOutOfDate(false);
    const outcome = await change(request);
    sending.current = false;
    setSaving(false);
    if (outcome.status === "saved") {
      if (request.intent === "leave-group") {
        onLeft();
        return;
      }
      const text = SPLIT_SAVED[request.intent];
      setToast((last) => ({ text, count: (last?.count ?? 0) + 1 }));
      setOpen(next);
      if (next) {
        sheetScroll.current?.scrollToTop();
      }
      return;
    }
    if (outcome.status === "conflict") {
      setError(CONFLICT_MESSAGE);
      setOutOfDate(true);
    } else {
      setError(outcome.status === "refused" ? outcome.line : SPLIT_PHONE.saveFailed);
    }
    onScrollTop();
    sheetScroll.current?.scrollToTop();
  };

  const money = moneyIn(group.currency);
  const standing = groupStanding(group);
  const { inUse, canChangeCurrency, leavingDeletes } = groupChanges(group, activity);
  const { balance, cost: yourCost } = standing.you;
  const name = (personId: string | null) =>
    splitPersonName(personId === null ? undefined : byId.get(personId));
  const nameOrYou = (personId: string | null) =>
    personId === group.you ? COPY.you : name(personId);
  const youIn = (p: { from: string; to: string }) =>
    p.from === group.you ? "from" : p.to === group.you ? "to" : null;
  const others = group.people.filter((p) => p.id !== group.you);
  const [firstToSettle] = standing.toSettle;
  const settling = standing.toSettle.length > 0;
  const today = getUkCalendarDate(now());

  const startPayment = (draft: SplitPaymentDraft) =>
    start({ kind: "payment", draft, newId: Crypto.randomUUID() });

  const costRow = (cost: SplitCostDto, i: number) => {
    const part = cost.parts.find((p) => p.personId === group.you);
    return (
      <SplitRow
        key={cost.id}
        label={cost.what}
        detail={[
          formatDate(cost.date),
          paidByLine(name(cost.paidBy), cost.paidBy === group.you),
          ...(cost.original
            ? [originalLine(moneyIn(cost.original.currency)(cost.original.amount))]
            : []),
        ].join(", ")}
        figure={money(cost.amount)}
        figureDetail={part ? yourPartLine(money(part.amount)) : NOT_IN_IT}
        divided={i > 0}
        onPress={() => start({ kind: "edit-cost", id: cost.id, form: cost.updatedAt })}
        accessibilityHint={SPLIT_PHONE.editCost}
        testID={`split-cost-${cost.id}`}
      />
    );
  };

  const personRow = (person: SplitPersonDto, i: number) => {
    const you = person.id === group.you;
    const stands = standing.balances.find((b) => b.personId === person.id)?.balance ?? 0;
    const words = you ? { owed: BALANCE_WORDS.youOwed, owes: BALANCE_WORDS.youOwe } : BALANCE_WORDS;
    const canEdit = you || (!person.hasFlump && person.name !== null);
    return (
      <SplitRow
        key={person.id}
        label={you ? COPY.you : splitPersonName(person)}
        detail={person.hasLeft ? COPY.left : undefined}
        figure={
          stands === 0
            ? COPY.settled
            : `${stands > 0 ? words.owed : words.owes} ${money(Math.abs(stands))}`
        }
        divided={i > 0}
        onPress={
          canEdit
            ? () => start({ kind: "edit-person", id: person.id, form: person.updatedAt })
            : undefined
        }
        accessibilityHint={canEdit ? SPLIT_PHONE.editPerson : undefined}
        testID={`split-person-${person.id}`}
      />
    );
  };

  const activityRow = (line: SplitActivityDto, i: number) => {
    const { costId } = line;
    return (
      <SplitRow
        key={line.id}
        label={activityLine({
          kind: line.kind,
          by: nameOrYou(line.by),
          person: nameOrYou(line.personId),
          what: line.what ?? "",
          money: money(line.amount ?? 0),
          changed: line.changed,
        })}
        detail={formatDate(getUkCalendarDate(new Date(line.at)))}
        divided={i > 0}
        action={
          line.canRestore && costId !== null
            ? {
                label: COPY.putBack,
                accessibilityLabel: putBackLabel(line.what ?? ""),
                pending: saving,
                onPress: () => {
                  setToast(null);
                  void send({ intent: "restore-cost", id: costId });
                },
              }
            : undefined
        }
        testID={`split-activity-${line.id}`}
      />
    );
  };

  const toastLine = toast ? (
    <Toast key={toast.count} message={toast.text} testID="split-toast" />
  ) : null;
  const sheet = sheetOf(open, isGone);

  const form = (): ReactNode => {
    switch (open?.kind) {
      case "add-cost":
      case "edit-cost":
        return (
          <SplitCostForm
            key={open.kind === "add-cost" ? open.newId : open.form}
            cost={openCost ?? null}
            newId={open.kind === "add-cost" ? open.newId : ""}
            group={group}
            todayIso={today}
            saving={saving}
            error={error}
            onSave={({ id, ...cost }, another) => {
              // An add whose answer was lost, sent again with a correction, is by now an edit.
              const saved = group.costs.find((c) => c.id === id);
              const from = open.kind === "edit-cost" ? open.form : saved?.updatedAt;
              void send(
                from === undefined
                  ? { intent: "add-cost", body: { id, ...cost } }
                  : { intent: "update-cost", id, body: cost, version: from },
                another ? newCost() : null,
              );
            }}
            onDelete={() => setAsking("delete-cost")}
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onCancel={close}
          />
        );
      case "add-person":
      case "edit-person":
        return (
          <SplitPersonForm
            key={open.kind === "add-person" ? open.newId : open.form}
            person={openPerson ?? null}
            isYou={openPerson?.id === group.you}
            canRemove={
              openPerson !== undefined && !openPerson.hasFlump && !inUse.has(openPerson.id)
            }
            saving={saving}
            error={error}
            onSave={(body) => {
              if (open.kind === "edit-person") {
                void send({ intent: "update-person", id: open.id, body, version: open.form });
                return;
              }
              const saved = byId.get(open.newId);
              void send(
                saved
                  ? { intent: "update-person", id: saved.id, body, version: saved.updatedAt }
                  : { intent: "add-person", body: { id: open.newId, name: body.name } },
              );
            }}
            onRemove={() => setAsking("remove-person")}
            onCancel={close}
          />
        );
      case "group":
        return (
          <SplitEditGroupForm
            key={open.form}
            name={group.name}
            currency={group.currency}
            canChangeCurrency={canChangeCurrency}
            saving={saving}
            error={error}
            onSave={(body) => void send({ intent: "update-group", body, version: open.form })}
            onCancel={close}
          />
        );
      case "payment":
        return (
          <SplitPaymentForm
            key={open.newId}
            initial={open.draft}
            people={group.people}
            currency={group.currency}
            todayIso={today}
            saving={saving}
            error={error}
            onSave={(payment) =>
              void send({ intent: "add-payment", body: { id: open.newId, ...payment } })
            }
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onCancel={close}
          />
        );
      default:
        return null;
    }
  };

  const addCost = (
    <Button label={COPY.addCost} testID="split-add-cost" onPress={() => start(newCost())} />
  );

  return (
    <>
      <Text accessibilityRole="header" textStyle="heading.lg" wholeWords>
        {group.name}
      </Text>
      {sheet ? null : toastLine}
      {error && !sheet ? <InlineAlert message={error} testID="split-group-alert" /> : null}
      <HeroFigure
        label={balance === 0 ? COPY.balance : balance > 0 ? COPY.youAreOwed : COPY.youOwe}
        value={Math.abs(balance)}
        text={money(Math.abs(balance))}
        caption={yourCostLine(money(yourCost))}
        testID="split-balance"
      />
      {addCost}
      {group.costs.length > 0 || group.payments.length > 0 ? (
        <View style={styles.section} testID="split-settle">
          <SectionHeader
            title={settling ? COPY.settleTitle : COPY.allSettled}
            description={settling ? COPY.settleDescription : COPY.allSettledLine}
            tile={{ name: "hand-coins", tone: "rose" }}
            testID="split-settle-header"
          />
          {settling ? (
            <Card padding="none">
              {standing.toSettle.map((pay, i) => {
                const line = paysLine(name(pay.from), name(pay.to), youIn(pay));
                return (
                  <SplitRow
                    key={`${pay.from}-${pay.to}`}
                    label={line}
                    figure={money(pay.amount)}
                    divided={i > 0}
                    action={{
                      label: COPY.markPaid,
                      accessibilityLabel: markPaidLabel(line),
                      onPress: () => startPayment(pay),
                    }}
                    testID={`split-settle-${pay.from}-${pay.to}`}
                  />
                );
              })}
            </Card>
          ) : null}
          {others.length > 0 ? (
            <Button
              label={COPY.recordPayment}
              variant="secondary"
              testID="split-record-payment"
              onPress={() =>
                startPayment({
                  from: firstToSettle?.from ?? group.you,
                  to: firstToSettle?.to ?? others[0]?.id ?? "",
                  amount: null,
                })
              }
            />
          ) : null}
        </View>
      ) : null}
      <View style={styles.section} testID="split-costs-section">
        <SectionHeader
          title={COPY.costsTitle}
          description={group.costs.length > 0 ? groupTotalLine(money(standing.total)) : undefined}
          tile={{ name: "receipt", tone: "rose" }}
          testID="split-costs-header"
        />
        {group.costs.length === 0 ? (
          <EmptyState
            title={COPY.noCostsTitle}
            description={COPY.noCostsDescription}
            testID="split-no-costs"
          />
        ) : (
          <Card padding="none">{group.costs.slice(0, NEWEST_COSTS).map(costRow)}</Card>
        )}
        {group.costs.length > NEWEST_COSTS ? (
          <CollapsibleDrawer
            label={SPLIT_PHONE.olderCosts}
            openLabel={SPLIT_PHONE.hideOlderCosts}
            testID="split-older-costs"
          >
            <Card padding="none">{group.costs.slice(NEWEST_COSTS).map(costRow)}</Card>
          </CollapsibleDrawer>
        ) : null}
      </View>
      <View style={styles.section} testID="split-people-section">
        <SectionHeader
          title={COPY.peopleTitle}
          tile={{ name: "users", tone: "rose" }}
          testID="split-people-header"
        />
        <Card padding="none">{group.people.map(personRow)}</Card>
        <Button
          label={COPY.addPerson}
          variant="secondary"
          testID="split-add-person"
          onPress={() => start({ kind: "add-person", newId: Crypto.randomUUID() })}
        />
      </View>
      {group.payments.length > 0 ? (
        <CollapsibleSection title={COPY.paymentsTitle} testID="split-payments">
          <Card padding="none">
            {group.payments.map((payment, i) => {
              const line = paidLine(name(payment.from), name(payment.to), youIn(payment));
              return (
                <SplitRow
                  key={payment.id}
                  label={line}
                  detail={formatDate(payment.date)}
                  figure={money(payment.amount)}
                  divided={i > 0}
                  action={{
                    label: SPLIT_CONFIRM.deletePayment,
                    accessibilityLabel: deletePaymentLabel(line),
                    variant: "dangerSubtle",
                    onPress: () => start({ kind: "delete-payment", id: payment.id }),
                  }}
                  testID={`split-payment-${payment.id}`}
                />
              );
            })}
          </Card>
        </CollapsibleSection>
      ) : null}
      {activity.length > 0 ? (
        <CollapsibleSection title={COPY.activityTitle} testID="split-activity">
          <Card padding="none">{activity.map(activityRow)}</Card>
        </CollapsibleSection>
      ) : null}
      <View style={styles.section}>
        <Button
          label={COPY.editGroup}
          variant="secondary"
          testID="split-edit-group"
          onPress={() => start({ kind: "group", form: group.updatedAt })}
        />
        <Button
          label={COPY.leaveGroup}
          variant="ghost"
          testID="split-leave-group"
          onPress={() => start({ kind: "leave" })}
        />
      </View>

      <SheetModal
        visible={sheet}
        animationType={system || chosen ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : close}
      >
        {sheet ? (
          <Screen testID="split-sheet" keyboardAware sheet ref={sheetScroll}>
            {toastLine}
            {form()}
          </Screen>
        ) : null}
        <ConfirmDialog
          visible={asking === "delete-cost" && openCost !== undefined}
          title={deleteTitle(openCost?.what ?? "")}
          message={SPLIT_CONFIRM.deleteCostDescription}
          confirmLabel={SPLIT_COST_FORM.delete}
          onConfirm={() => {
            setAsking(null);
            if (openCost) {
              void send({ intent: "delete-cost", id: openCost.id });
            }
          }}
          onCancel={() => setAsking(null)}
        />
        <ConfirmDialog
          visible={asking === "remove-person" && openPerson !== undefined}
          title={removePersonTitle(splitPersonName(openPerson))}
          message={SPLIT_CONFIRM.removePersonDescription}
          confirmLabel={SPLIT_CONFIRM.removePerson}
          onConfirm={() => {
            setAsking(null);
            if (openPerson) {
              void send({ intent: "remove-person", id: openPerson.id });
            }
          }}
          onCancel={() => setAsking(null)}
        />
      </SheetModal>
      <ConfirmDialog
        visible={open?.kind === "leave" && !saving}
        title={leavingDeletes ? deleteTitle(group.name) : leaveGroupTitle(group.name)}
        message={leavingDeletes ? SPLIT_CONFIRM.deleteDescription : SPLIT_CONFIRM.leaveDescription}
        confirmLabel={leavingDeletes ? SPLIT_CONFIRM.deleteGroup : SPLIT_CONFIRM.leave}
        onConfirm={() => {
          setOpen(null);
          void send({ intent: "leave-group", deletesGroup: leavingDeletes });
        }}
        onCancel={close}
      />
      <ConfirmDialog
        visible={openPayment !== undefined && !saving}
        title={deletePaymentTitle(money(openPayment?.amount ?? 0))}
        message={SPLIT_CONFIRM.deletePaymentDescription}
        confirmLabel={SPLIT_CONFIRM.deletePayment}
        onConfirm={() => {
          setOpen(null);
          if (openPayment) {
            void send({ intent: "delete-payment", id: openPayment.id });
          }
        }}
        onCancel={close}
      />
    </>
  );
}

/** Whether what is open is a sheet, and not a question asked over the page. */
const sheetOf = (open: Open | null, isGone: boolean): boolean =>
  open !== null && !isGone && open.kind !== "leave" && open.kind !== "delete-payment";

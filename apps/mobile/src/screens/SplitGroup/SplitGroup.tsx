import type {
  AddSplitCostRequest,
  SplitActivityDto,
  SplitCostDto,
  SplitGroupResponse,
  SplitPersonDto,
} from "@flump/api-contract";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import {
  COST_CHANGED_MEANWHILE,
  activityLine,
  BALANCE_WORDS,
  deletePaymentLabel,
  deletePaymentTitle,
  deleteTitle,
  endAccessLabel,
  endAccessTitle,
  groupTotalLine,
  leaveGroupTitle,
  markPaidLabel,
  moneyIn,
  NOT_IN_IT,
  originalLine,
  paidByLine,
  paidLine,
  paymentRecordedLine,
  paysLine,
  putBackLabel,
  removePersonTitle,
  SPLIT_CONFIRM,
  SPLIT_COST_FORM,
  SPLIT_COSTS_PAGE,
  SPLIT_END_ACCESS,
  SPLIT_GONE,
  SPLIT_GROUP_PAGE as COPY,
  SPLIT_PHONE,
  SPLIT_SAVED,
  SPLIT_SHARE,
  splitPersonName,
  splitShareText,
  yourCostLine,
  yourPartLine,
} from "@flump/copy/splitCosts";
import { getUkCalendarDate } from "@flump/finance-engine/self-assessment";
import {
  addIdFor,
  groupChanges,
  groupStanding,
  keepTyped,
  sentAdds,
} from "@flump/finance-engine/split-costs";
import type { SentAdd } from "@flump/finance-engine/split-costs";
import { formatDate } from "@flump/format";
import * as Crypto from "expo-crypto";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { SplitShareForm } from "../../components/SplitShareForm/SplitShareForm";
import type { SplitShareFormProps } from "../../components/SplitShareForm/SplitShareForm";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { TRY_AGAIN } from "../../copy/auth";
import { OFFLINE_EDITS, rowNotes } from "../../copy/offline";
import { useOutboxContext, useOutboxState } from "../../data/OutboxProvider";
import { shareLink } from "../../data/shareLink";
import type { ShareLink } from "../../data/shareLink";
import {
  hasLanded,
  isGroupGone,
  isUntouched,
  useLoadExchangeRates,
  useSplitGroup,
  useSplitGroupChanges,
  useSplitGroupLink,
} from "../../data/splitCosts";
import type { SplitChange, SplitGroupRead } from "../../data/splitCosts";
import { isStillHere, keptCost } from "../../data/splitCostsKept";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { createDeviceClipboard } from "../../device/clipboard";
import type { ClipboardWriter } from "../../device/clipboard";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { createStyles } from "./SplitGroup.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** The costs shown before "Show older costs". */
const NEWEST_COSTS = 20;

/** The website's page a share link opens (`SPLIT_LINK_ROUTE` there), with no account needed. */
const LINK_ROUTE = "/split";

export interface SplitGroupProps {
  /** The group's id, from the route. */
  id: string;
  /**
   * The group as Flump last sent it, with one thing to do: add a cost, kept on the phone to send
   * later. With no group held, or on a phone that keeps nothing, it says there is no connection.
   */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** Back to the list: after leaving, or when the group is not there. */
  onOpenList: () => void;
  /** The website, where a share link opens. Without it in this build, sharing is not offered. */
  webAppOrigin: string | null;
  /** Injected clock for tests. */
  now?: () => Date;
  /** The phone's own share sheet and clipboard; replaced in tests. */
  share?: ShareLink;
  clipboard?: ClipboardWriter;
}

const deviceClipboard = createDeviceClipboard();

const SAVED = { ...SPLIT_SAVED, "turn-on-link": SPLIT_PHONE.linkMade };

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
  webAppOrigin,
  now = () => new Date(),
  share = shareLink,
  clipboard = deviceClipboard,
}: SplitGroupProps) {
  const query = useSplitGroup(id, { enabled: !offline });
  const { read } = query;
  const loading = read === undefined && query.error === null;
  const skeleton = useDelayedLoading(loading && !offline);
  if (offline && read === undefined) {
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
  if (read === undefined) {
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
    <GroupPage
      read={read}
      now={now}
      // Offline, the notice above the page gives their age.
      outOfDate={query.error !== null && !offline}
      reading={query.isFetching}
      onReadAgain={async () => {
        await query.refetch();
      }}
      offline={offline}
      onRetry={onRetry}
      onSignOut={onSignOut}
      onLeft={onOpenList}
      webAppOrigin={webAppOrigin}
      share={share}
      clipboard={clipboard}
    />
  );
}

/**
 * What is open over the page: a sheet, or a question. Costs, people and payments are held by id.
 * `form` is the version an edit started from: the save sends it, so a change somebody else makes
 * meanwhile is never overwritten.
 */
type Open =
  | { kind: "add-cost"; newId: string }
  /** `kept`: not sent when the form was opened. */
  | {
      kind: "edit-cost";
      id: string;
      form: string;
      kept?: boolean;
      /** The cost as the form opened on it, to tell what has been changed in the form. */
      opened?: SplitCostDto;
      /** What the form goes on from after somebody else changed the cost. */
      typed?: SplitCostDto;
      began?: Open;
    }
  | { kind: "add-person"; newId: string }
  | { kind: "edit-person"; id: string; form: string }
  | { kind: "group"; form: string }
  | { kind: "payment"; draft: SplitPaymentDraft; newId: string }
  | { kind: "share" }
  | { kind: "end-access"; id: string; form: string }
  | { kind: "leave" }
  | { kind: "delete-payment"; id: string };

type Question = "delete-cost" | "remove-person" | "turn-off-link";

/** What went wrong, shown where it belongs: on the form that sent it, or on the page (null). */
interface Problem {
  from: Open | null;
  line: string;
  /** The save it came from. There is none where somebody else deleted what was open. */
  tried?: { request: SplitChange; status: "conflict" | "refused" | "failed" };
}

interface Message {
  text: string;
  count: number;
}

/** What each outcome says of an add. One kept on this phone is sent from there, under its own id. */
const ADD_ANSWERS = {
  saved: "saved",
  kept: "saved",
  refused: "refused",
  conflict: "none",
  failed: "none",
} as const;

const newCost = (): Open => ({ kind: "add-cost", newId: Crypto.randomUUID() });

function GroupPage({
  read,
  now,
  outOfDate,
  reading,
  onReadAgain,
  offline,
  onRetry,
  onSignOut,
  onLeft,
  webAppOrigin,
  share,
  clipboard,
}: {
  read: SplitGroupRead;
  now: () => Date;
  /** The last read failed, so these figures are from an earlier one. */
  outOfDate: boolean;
  reading: boolean;
  onReadAgain: () => Promise<void>;
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  onLeft: () => void;
  webAppOrigin: string | null;
  share: ShareLink;
  clipboard: ClipboardWriter;
}) {
  const { group, activity } = read;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { system, chosen } = useMotionPreference();
  const change = useSplitGroupChanges(group.id);
  const loadRates = useLoadExchangeRates();
  // Whether this phone can keep a cost to send later. Without that, offline there is nothing to do.
  const keeps = useOutboxContext() !== null;
  const { edits } = useOutboxState();
  const pageScroll = useRef<ScreenHandle>(null);
  const sheetScroll = useRef<ScreenHandle>(null);
  const [open, setOpen] = useState<Open | null>(null);
  /** Asked over the open sheet, whose cost or person it is about. */
  const [asking, setAsking] = useState<Question | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  /**
   * The next payment's id, kept until one with it is known to be recorded. So a payment tried again
   * after a lost answer, from the same form or a new one, is never recorded twice.
   */
  const [paymentId, setPaymentId] = useState(() => Crypto.randomUUID());
  /** Kept until each is known to be saved, so none is ever added twice. See `addIdFor`. */
  const [adds, setAdds] = useState<Array<SentAdd<Open | null>>>([]);
  const [toast, setToast] = useState<Message | null>(null);
  // One save at a time, also between a press and the next render.
  const sending = useRef(false);
  /** Each id and name a new person was sent with: one whose answer was lost may have been saved. */
  const addedAs = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const byId = new Map(group.people.map((p) => [p.id, p]));
  const openCost =
    open?.kind === "edit-cost" ? group.costs.find((c) => c.id === open.id) : undefined;
  const openPerson = open?.kind === "edit-person" ? byId.get(open.id) : undefined;
  const openPayment =
    open?.kind === "delete-payment" ? group.payments.find((p) => p.id === open.id) : undefined;
  // Whoever can no longer be put out is not: nothing is left to ask.
  const toEnd =
    open?.kind === "end-access"
      ? group.people.find((p) => p.id === open.id && p.canEndAccess)
      : undefined;
  const isGone =
    (open?.kind === "edit-cost" && !openCost) ||
    (open?.kind === "edit-person" && !openPerson) ||
    (open?.kind === "delete-payment" && !openPayment);
  const version = open?.kind === "group" ? group.updatedAt : (openCost ?? openPerson)?.updatedAt;
  const mine = problem?.from === open ? problem : null;

  const say = (text: string) => setToast((last) => ({ text, count: (last?.count ?? 0) + 1 }));
  const closeSheet = () => {
    setAsking(null);
    setOpen(null);
  };

  if (!saving) {
    const tried = problem?.tried;
    if (tried && tried.request.intent !== "leave-group" && hasLanded(tried.request, group)) {
      // The answer was lost, and the group shows the change was made: it is done, not to be done
      // again. Only a payment refused for being there with other details still needs its line.
      if (tried.status === "refused" && tried.request.intent === "add-payment") {
        setProblem({ from: null, line: problem.line });
      } else {
        setProblem(null);
        say(
          tried.request.intent === "add-payment"
            ? paymentRecordedLine(moneyIn(group.currency)(tried.request.body.amount))
            : SAVED[tried.request.intent],
        );
      }
      if (open !== null && problem.from === open) {
        closeSheet();
      }
    } else if (open?.kind === "end-access" && !toEnd) {
      // Out already. Left open, the question would come back should anybody join under that name.
      setOpen(null);
    } else if (isGone) {
      closeSheet();
      // A cost Flump has turned down is not gone: the box above the page says what happened to it.
      const stillKept =
        open !== null &&
        "id" in open &&
        edits.some((e) => e.kind === "splitCost.add" && e.target === open.id);
      setProblem(stillKept ? null : { from: null, line: SPLIT_GONE });
    } else if (
      mine?.tried?.status === "conflict" &&
      open !== null &&
      "form" in open &&
      version &&
      version !== open.form
    ) {
      // Only once the latest is here, so the form never holds old details under the new version.
      // A cost keeps what was typed; a name is quicker to type again than to explain.
      const { request } = mine.tried;
      const typed =
        open.kind === "edit-cost" && open.opened && openCost && request.intent === "update-cost"
          ? keepTyped(open.opened, openCost, request.body)
          : null;
      const again =
        open.kind === "edit-cost" && typed
          ? { ...open, form: version, opened: openCost, typed, began: open.began ?? open }
          : { ...open, form: version };
      setOpen(again);
      // Its own refusal only: a later change is met by the next save, never by wiping the form.
      setProblem({ from: again, line: typed ? COST_CHANGED_MEANWHILE : mine.line });
    }
  }

  const start = (next: Open) => {
    setProblem(null);
    setToast(null);
    setOpen(next);
  };
  /** Only what the form was told goes with it: a save made from the page may have failed since. */
  const close = () => {
    setProblem((now) => (now?.from === open ? null : now));
    setToast(null);
    closeSheet();
  };

  /**
   * One at a time. What sent it stays as it is until the answer, and only that closes: a form
   * opened while the page itself was saving is left alone.
   */
  const send = async (from: Open | null, request: SplitChange, next: Open | null = null) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setSaving(true);
    setProblem((now) => (now?.from === from ? null : now));
    const outcome = await change(request);
    sending.current = false;
    if (!mounted.current) {
      return;
    }
    setSaving(false);
    if (request.intent === "add-cost") {
      const add = { form: from, cost: request.body };
      const answer = ADD_ANSWERS[outcome.status];
      setAdds((now) => sentAdds(now, add, answer, () => Crypto.randomUUID()));
    }
    if (outcome.status === "saved" || outcome.status === "kept") {
      if (request.intent === "leave-group") {
        onLeft();
        return;
      }
      if (request.intent === "add-payment") {
        setPaymentId(Crypto.randomUUID());
      }
      say(outcome.status === "kept" ? OFFLINE_EDITS.kept : SAVED[request.intent]);
      if (from !== null) {
        setOpen((now) => (now === from ? next : now));
      }
      if (next) {
        sheetScroll.current?.scrollToTop();
      }
      return;
    }
    const line = {
      conflict: CONFLICT_MESSAGE,
      failed: SPLIT_PHONE.saveFailed,
      refused: outcome.status === "refused" ? outcome.line : "",
    }[outcome.status];
    setProblem({ from, line, tried: { request, status: outcome.status } });
    (from === null ? pageScroll : sheetScroll).current?.scrollToTop();
  };

  /**
   * An add whose answer was lost turns out to have been saved, and somebody has changed it since.
   * Sending it again would undo their change, so the form starts again from what is there.
   */
  const startFromSaved = (again: Open) => {
    setOpen(again);
    setProblem({ from: again, line: CONFLICT_MESSAGE });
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

  const startPayment = (draft: SplitPaymentDraft) => {
    const used = group.payments.some((p) => p.id === paymentId);
    const newId = used ? Crypto.randomUUID() : paymentId;
    setPaymentId(newId);
    start({ kind: "payment", draft, newId });
  };

  const costRow = (cost: SplitCostDto, i: number) => {
    const part = cost.parts.find((p) => p.personId === group.you);
    const kept = keptCost(edits, cost.id);
    // Offline only a cost never sent can change, and one on its way can change once it is there.
    const canEdit = kept ? isStillHere(kept) : !offline;
    const about = [
      formatDate(cost.date),
      paidByLine(name(cost.paidBy), cost.paidBy === group.you),
      ...(cost.original
        ? [originalLine(moneyIn(cost.original.currency)(cost.original.amount))]
        : []),
    ].join(", ");
    return (
      <SplitRow
        key={cost.id}
        label={cost.what}
        detail={rowNotes([about, kept ? OFFLINE_EDITS.notSent : null]) ?? undefined}
        figure={money(cost.amount)}
        figureDetail={part ? yourPartLine(money(part.amount)) : NOT_IN_IT}
        divided={i > 0}
        onPress={
          canEdit
            ? () =>
                start({
                  kind: "edit-cost",
                  id: cost.id,
                  form: cost.updatedAt,
                  kept: kept !== undefined,
                  opened: cost,
                })
            : undefined
        }
        accessibilityHint={canEdit ? SPLIT_PHONE.editCost : undefined}
        testID={`split-cost-${cost.id}`}
      />
    );
  };

  const personRow = (person: SplitPersonDto, i: number) => {
    const you = person.id === group.you;
    const stands = standing.balances.find((b) => b.personId === person.id)?.balance ?? 0;
    const words = you ? { owed: BALANCE_WORDS.youOwed, owes: BALANCE_WORDS.youOwe } : BALANCE_WORDS;
    const canEdit = !offline && (you || (!person.hasFlump && person.name !== null));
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
        action={
          person.canEndAccess && !offline
            ? {
                label: COPY.endAccess,
                accessibilityLabel: endAccessLabel(splitPersonName(person)),
                variant: "dangerSubtle",
                pending: saving,
                onPress: () => start({ kind: "end-access", id: person.id, form: person.updatedAt }),
              }
            : undefined
        }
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
          line.canRestore && costId !== null && !offline
            ? {
                label: COPY.putBack,
                accessibilityLabel: putBackLabel(line.what ?? ""),
                pending: saving,
                onPress: () => {
                  setToast(null);
                  void send(null, { intent: "restore-cost", id: costId });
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
  const error = mine?.line ?? null;

  const form = (): ReactNode => {
    switch (open?.kind) {
      case "add-cost":
      case "edit-cost":
        return (
          <SplitCostForm
            key={open.kind === "add-cost" ? open.newId : open.form}
            cost={(open.kind === "edit-cost" ? open.typed : null) ?? openCost ?? null}
            newId={open.kind === "add-cost" ? open.newId : ""}
            idFor={(typed) => addIdFor(adds, open, typed, group.costs)}
            group={group}
            todayIso={today}
            loadRates={offline ? undefined : loadRates}
            saving={saving}
            offline={offline}
            kept={keeps && (open.kind === "add-cost" || keptCost(edits, open.id) !== undefined)}
            error={error}
            onSave={(typed, another) => {
              const { id, ...cost } = typed;
              const next = another ? newCost() : null;
              const saved = group.costs.find((c) => c.id === id);
              if (open.kind === "edit-cost") {
                // Sent since the form opened, and nobody has touched it: still this form's to change.
                const justSent = open.kept && saved && isUntouched(saved);
                const from = justSent ? saved.updatedAt : open.form;
                void send(open, { intent: "update-cost", id, body: cost, version: from }, next);
              } else if (!saved) {
                void send(open, { intent: "add-cost", body: typed }, next);
              } else if (isUntouched(saved)) {
                // Nobody has touched it since, so what is typed now is a correction to it.
                const { updatedAt } = saved;
                void send(
                  open,
                  { intent: "update-cost", id, body: cost, version: updatedAt },
                  next,
                );
              } else {
                startFromSaved({ kind: "edit-cost", id, form: saved.updatedAt, opened: saved });
              }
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
            offline={offline}
            error={error}
            onSave={(body) => {
              const id = open.kind === "edit-person" ? open.id : open.newId;
              const saved = byId.get(id);
              if (open.kind === "edit-person") {
                void send(open, { intent: "update-person", id, body, version: open.form });
              } else if (!saved) {
                addedAs.current.add(`${id} ${body.name}`);
                void send(open, { intent: "add-person", body: { id, name: body.name } });
              } else if (addedAs.current.has(`${id} ${saved.name}`) && !saved.hasLeft) {
                // Still as this form sent it, so what is typed now is a correction to it.
                const { updatedAt } = saved;
                addedAs.current.add(`${id} ${body.name}`);
                void send(open, { intent: "update-person", id, body, version: updatedAt });
              } else {
                startFromSaved({ kind: "edit-person", id, form: saved.updatedAt });
              }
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
            offline={offline}
            error={error}
            onSave={(body) => void send(open, { intent: "update-group", body, version: open.form })}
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
            offline={offline}
            error={error}
            onSave={(payment) =>
              void send(open, { intent: "add-payment", body: { id: open.newId, ...payment } })
            }
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onCancel={close}
          />
        );
      case "share":
        return (
          <ShareGroup
            group={group}
            webAppOrigin={webAppOrigin}
            tried={mine?.tried?.request.intent}
            saving={saving}
            offline={offline}
            error={error}
            // The form stays open, now with the link to send.
            onMake={() => void send(open, { intent: "turn-on-link" }, open)}
            onSend={(url) =>
              void share({ title: group.name, text: splitShareText(group.name), url })
            }
            onCopy={async (url) => {
              setToast(null);
              const copied = await clipboard.copy(url);
              if (copied) {
                say(SPLIT_SHARE.copiedSaid);
              }
              return copied;
            }}
            onTurnOff={() => setAsking("turn-off-link")}
            onClose={close}
          />
        );
      default:
        return null;
    }
  };

  const waiting = group.costs.some((cost) => keptCost(edits, cost.id));
  const addCost = (
    <Button
      label={COPY.addCost}
      icon="plus"
      testID="split-add-cost"
      onPress={() => start(newCost())}
    />
  );

  // An open form keeps what was typed until the connection is back. With none, the page says so.
  if (offline && !keeps && !sheet) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  return (
    <Screen
      edges={EDGES}
      testID="split-group"
      ref={pageScroll}
      onRefresh={onReadAgain}
      refreshPaused={offline}
    >
      <Text accessibilityRole="header" textStyle="heading.lg">
        {group.name}
      </Text>
      {sheet ? null : toastLine}
      {problem?.from === null && !sheet ? (
        <InlineAlert message={problem.line} testID="split-group-alert" />
      ) : null}
      {outOfDate ? (
        <View style={styles.section}>
          <InlineAlert tone="info" message={SPLIT_PHONE.outOfDate} testID="split-out-of-date" />
          <Button
            label={TRY_AGAIN}
            variant="secondary"
            pending={reading}
            testID="split-read-again"
            onPress={() => void onReadAgain()}
          />
        </View>
      ) : null}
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
                    // Never from held figures, as the payment may be there already, nor for a cost
                    // that Flump may yet turn down.
                    action={
                      outOfDate || offline || waiting
                        ? undefined
                        : {
                            label: COPY.markPaid,
                            accessibilityLabel: markPaidLabel(line),
                            onPress: () => startPayment(pay),
                          }
                    }
                    testID={`split-settle-${pay.from}-${pay.to}`}
                  />
                );
              })}
            </Card>
          ) : null}
          {others.length > 0 && !outOfDate && !offline ? (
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
          action={
            offline ? null : (
              <Button
                label={COPY.addPerson}
                icon="plus"
                variant="secondary"
                size="sm"
                testID="split-add-person"
                onPress={() => start({ kind: "add-person", newId: Crypto.randomUUID() })}
              />
            )
          }
        />
        <Card padding="none">{group.people.map(personRow)}</Card>
        {offline || webAppOrigin === null ? null : (
          <Button
            label={SPLIT_SHARE.title}
            variant="secondary"
            testID="split-share"
            onPress={() => start({ kind: "share" })}
          />
        )}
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
                  action={
                    offline
                      ? undefined
                      : {
                          label: SPLIT_CONFIRM.deletePayment,
                          accessibilityLabel: deletePaymentLabel(line),
                          variant: "dangerSubtle",
                          onPress: () => start({ kind: "delete-payment", id: payment.id }),
                        }
                  }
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
      {offline ? null : (
        <View style={styles.section}>
          <Button
            label={COPY.editGroup}
            icon="pencil"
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
      )}

      <SheetModal
        visible={sheet}
        animationType={system || chosen ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : close}
        form={open?.kind === "edit-cost" && open.began ? open.began : open}
        testID="split-sheet-window"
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
          message={
            openCost && keptCost(edits, openCost.id)
              ? SPLIT_PHONE.deleteKept
              : SPLIT_CONFIRM.deleteCostDescription
          }
          confirmLabel={SPLIT_COST_FORM.delete}
          onConfirm={() => {
            setAsking(null);
            if (openCost) {
              void send(open, { intent: "delete-cost", id: openCost.id });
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
              void send(open, { intent: "remove-person", id: openPerson.id });
            }
          }}
          onCancel={() => setAsking(null)}
        />
        <ConfirmDialog
          visible={asking === "turn-off-link" && open?.kind === "share"}
          title={SPLIT_SHARE.turnOffTitle}
          message={SPLIT_SHARE.turnOffDescription}
          confirmLabel={SPLIT_SHARE.turnOff}
          onConfirm={() => {
            setAsking(null);
            void send(open, { intent: "turn-off-link" });
          }}
          onCancel={() => setAsking(null)}
        />
      </SheetModal>
      <ConfirmDialog
        visible={toEnd !== undefined && !saving}
        title={endAccessTitle(splitPersonName(toEnd))}
        message={SPLIT_END_ACCESS.description}
        confirmLabel={SPLIT_END_ACCESS.confirm}
        onConfirm={() => {
          setOpen(null);
          if (open?.kind === "end-access") {
            void send(null, { intent: "end-access", id: open.id, version: open.form });
          }
        }}
        onCancel={close}
      />
      <ConfirmDialog
        visible={open?.kind === "leave" && !saving}
        title={leavingDeletes ? deleteTitle(group.name) : leaveGroupTitle(group.name)}
        message={leavingDeletes ? SPLIT_CONFIRM.deleteDescription : SPLIT_CONFIRM.leaveDescription}
        confirmLabel={leavingDeletes ? SPLIT_CONFIRM.deleteGroup : SPLIT_CONFIRM.leave}
        onConfirm={() => {
          setOpen(null);
          void send(null, { intent: "leave-group", deletesGroup: leavingDeletes });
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
            void send(null, { intent: "delete-payment", id: openPayment.id });
          }
        }}
        onCancel={close}
      />
    </Screen>
  );
}

/**
 * The sheet that shares the group. It alone reads the link, so the link is only in memory while the
 * sheet is open.
 */
function ShareGroup({
  group,
  webAppOrigin,
  tried,
  error,
  ...form
}: Omit<SplitShareFormProps, "link" | "loadFailed" | "onTryAgain"> & {
  group: SplitGroupResponse;
  webAppOrigin: string | null;
  /** What `error` is about. */
  tried: SplitChange["intent"] | undefined;
}) {
  const {
    data: token,
    isError,
    isFetching,
    refetch,
  } = useSplitGroupLink(group.id, {
    enabled: !form.offline,
  });
  // The answer was lost, and the link shows the change was made.
  const done = tried === "turn-on-link" ? Boolean(token) : token === null;
  return (
    <SplitShareForm
      {...form}
      link={token ? `${webAppOrigin}${LINK_ROUTE}/${token}` : token}
      loadFailed={isError && !isFetching}
      error={tried !== undefined && done ? null : error}
      onTryAgain={() => void refetch()}
    />
  );
}

/** Asked over the page itself. */
const QUESTIONS: ReadonlySet<Open["kind"]> = new Set(["leave", "delete-payment", "end-access"]);

/** Whether what is open is a sheet, and not a question asked over the page. */
const sheetOf = (open: Open | null, isGone: boolean): boolean =>
  open !== null && !isGone && !QUESTIONS.has(open.kind);

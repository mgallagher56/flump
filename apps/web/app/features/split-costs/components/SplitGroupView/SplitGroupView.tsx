import type {
  AddSplitCostRequest,
  SplitActivityDto,
  SplitCostDto,
  SplitGroupResponse,
  SplitPaymentDto,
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
  editPersonLabel,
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
  paysLine,
  putBackLabel,
  removePersonTitle,
  SPLIT_CONFIRM,
  SPLIT_COSTS_PAGE,
  SPLIT_END_ACCESS,
  SPLIT_GROUP_PAGE as COPY,
  SPLIT_SHARE,
  splitPersonName as nameOf,
  yourCostLine,
  yourPartLine,
} from "@flump/copy/splitCosts";
import { getUkCalendarDate } from "@flump/finance-engine";
import {
  addIdFor,
  groupChanges,
  groupStanding,
  keepTyped,
  sentAdds,
} from "@flump/finance-engine/split-costs";
import type { SentAdd } from "@flump/finance-engine/split-costs";
import { HandCoins, History, Pencil, Plus, Receipt, Trash2, Users } from "@flump/icons/web";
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
  IconButton,
  InlineAlert,
  Money,
  PageBody,
  PageHeader,
  PageSection,
} from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useRef, useState } from "react";
import type { FC } from "react";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import type { SaveState } from "~/hooks/useIntentSave";
import { SPLIT_COSTS_ROUTE } from "../../splitCosts";
import type { SplitCostsSave } from "../../splitCosts";
import { CostDialog } from "../CostDialog/CostDialog";
import { EditGroupDialog } from "../EditGroupDialog/EditGroupDialog";
import { PaymentDialog } from "../PaymentDialog/PaymentDialog";
import type { PaymentDraft } from "../PaymentDialog/PaymentDialog";
import { PersonDialog } from "../PersonDialog/PersonDialog";
import { ShareDialog } from "../ShareDialog/ShareDialog";
import { headerActions, rowButton, rowEnd } from "./SplitGroupView.styles";

export interface SplitGroupViewProps {
  group: SplitGroupResponse;
  /** Newest first. */
  activity: ReadonlyArray<SplitActivityDto>;
  /** The secret of the group's share link, or null while it is off. */
  linkToken: string | null;
  /** Today in London, "YYYY-MM-DD". */
  today: string;
  state: SaveState;
  save: (request: SplitCostsSave) => void;
}

/**
 * What is open over the page. Costs and people are held by id. `form` is the version an edit
 * started from: the save sends it, so a change somebody else makes meanwhile is never overwritten.
 */
type Open =
  | {
      kind: "cost";
      id: string | "new";
      form: string;
      /** The cost as the form opened on it, to tell what has been changed in the form. */
      opened?: SplitCostDto;
      /** What the form goes on from after somebody else changed the cost. */
      kept?: SplitCostDto;
    }
  | { kind: "person"; id: string | "new"; form: string }
  | { kind: "group"; form: string }
  | { kind: "payment"; draft: PaymentDraft; newId: string }
  | { kind: "leave" }
  | { kind: "share" }
  | { kind: "turn-off-link" }
  | { kind: "end-access"; id: string; form: string }
  | { kind: "delete-cost"; id: string }
  | { kind: "remove-person"; id: string }
  | { kind: "delete-payment"; id: string };

const DELETES: ReadonlySet<Open["kind"] | undefined> = new Set([
  "delete-cost",
  "remove-person",
  "delete-payment",
]);

/** `/app/split-costs/:group`: where the reader stands, how to settle up, and every cost. */
export const SplitGroupView: FC<SplitGroupViewProps> = ({
  group,
  activity,
  linkToken,
  today,
  state,
  save,
}) => {
  const [open, setOpen] = useState<Open | null>(null);
  // Which form (null for the page itself) sent the last save: only that one closes when it lands,
  // or shows why it was refused. Each opening is a new object, so an older one never matches.
  const [sent, setSent] = useState<{
    from: Open | null;
    another: boolean;
    cost?: AddSplitCostRequest;
  } | null>(null);
  // Kept until each is known to be saved, so none is ever added twice. See `addIdFor`.
  const [adds, setAdds] = useState<Array<SentAdd<Open | null>>>([]);
  const [answered, setAnswered] = useState(state.answers);
  const [landed, setLanded] = useState(state.count);
  // The next payment's id, kept until one with it is known to be recorded. So a payment tried again
  // after a lost answer, from the same form or a new one, is never recorded twice.
  const [paymentId, setPaymentId] = useState(() => crypto.randomUUID());
  // The form that started again as somebody had changed what it was about to save over.
  const [restarted, setRestarted] = useState<Open | null>(null);
  // Each id and name a new person was sent with: one whose answer was lost may have been saved.
  const addedAs = useRef(new Set<string>());
  const newCost = (): Open => ({ kind: "cost", id: "new", form: `new ${state.count}` });
  const close = () => {
    if (state.saving && sent?.from === open) {
      // Its form is gone: should this fail, it is said on the page.
      setSent({ ...sent, from: null });
    }
    setOpen(null);
  };

  const byId = new Map(group.people.map((p) => [p.id, p]));
  const openId = open !== null && "id" in open && open.id !== "new" ? open.id : undefined;
  const openCost = group.costs.find((c) => c.id === openId);
  const openPerson = openId === undefined ? undefined : byId.get(openId);
  const openPayment = group.payments.find((p) => p.id === openId);
  const isGone = openId !== undefined && !openCost && !openPerson && !openPayment;
  // A payment has no edit: one that was saved by a try whose answer was lost is put right from the
  // page, so its form closes.
  const isRecorded =
    open?.kind === "payment" &&
    state.error !== null &&
    group.payments.some((p) => p.id === open.newId);
  const latest = open?.kind === "group" ? group : (openCost ?? openPerson);

  if (answered !== state.answers) {
    setAnswered(state.answers);
    const add = adds.find((a) => a.cost.id === sent?.cost?.id);
    if (add && (landed !== state.count || state.keyUsed)) {
      const answer = state.keyUsed ? "refused" : "saved";
      setAdds(sentAdds(adds, add, answer, () => crypto.randomUUID()));
    }
  }
  if (landed !== state.count) {
    setLanded(state.count);
    setSent(null);
    if (open?.kind === "payment" && sent?.from === open) {
      setPaymentId(crypto.randomUUID());
    }
    // Making the link is only the start: its form stays, now with the link to copy.
    if (open !== null && sent?.from === open && open.kind !== "share") {
      setOpen(sent.another ? newCost() : null);
    }
  } else if (isGone || isRecorded) {
    // Deleted by somebody else, or saved already. What was refused is then said on the page, but
    // not of a delete: what it was to delete has gone, so it did what was asked.
    const isDone = isGone && DELETES.has(open?.kind);
    setOpen(null);
    setSent(sent?.from === open && !isDone ? { from: null, another: false } : null);
  } else if (
    state.conflict &&
    open !== null &&
    "form" in open &&
    sent?.from === open &&
    latest &&
    latest.updatedAt !== open.form
  ) {
    // Changed somewhere else: go on from the latest, with the line that says so. A cost keeps what
    // was typed; a name is quicker to type again than to explain.
    const again =
      open.kind === "cost" && open.opened && openCost && sent.cost
        ? {
            ...open,
            form: latest.updatedAt,
            opened: openCost,
            kept: keepTyped(open.opened, openCost, sent.cost),
          }
        : { ...open, form: latest.updatedAt };
    setOpen(again);
    setSent({ from: again, another: false });
  }

  const money = moneyIn(group.currency);
  const standing = groupStanding(group);
  const { balance, cost: yourCost } = standing.you;
  const name = (id: string | null) => nameOf(id === null ? undefined : byId.get(id));
  const nameOrYou = (id: string | null) => (id === group.you ? COPY.you : name(id));
  const youIn = (p: { from: string; to: string }) => {
    if (p.from === group.you) {
      return "from";
    }
    return p.to === group.you ? "to" : null;
  };
  const { inUse, canChangeCurrency, leavingDeletes } = groupChanges(group, activity);
  const others = group.people.filter((p) => p.id !== group.you);

  const send = (request: SplitCostsSave, another = false, cost?: AddSplitCostRequest) => {
    // One at a time: a second would throw away the first one's answer.
    if (state.saving) {
      return;
    }
    setSent({ from: open, another, cost });
    if (cost && request.intent === "add-cost") {
      setAdds(sentAdds(adds, { form: open, cost }, "none", () => crypto.randomUUID()));
    }
    setRestarted(null);
    save(request);
  };
  /**
   * An add whose answer was lost turns out to have been saved, and somebody has changed it since.
   * Sending it again would undo their change, so the form starts again from what is there.
   */
  const startFromSaved = (again: Open) => {
    setOpen(again);
    setRestarted(again);
  };
  const refusal =
    state.conflict && open?.kind === "cost" && open.kept ? COST_CHANGED_MEANWHILE : state.error;
  const failed = sent?.from === open ? refusal : null;
  const error = open !== null && restarted === open && !failed ? CONFLICT_MESSAGE : failed;
  const stateIn: SaveState = { ...state, error };

  const addCost: PageAction = {
    id: "split-add-cost",
    label: COPY.addCost,
    icon: Plus,
    onSelect: () => setOpen(newCost()),
  };
  const startPayment = (draft: PaymentDraft) => {
    const used = group.payments.some((p) => p.id === paymentId);
    const newId = used ? crypto.randomUUID() : paymentId;
    setPaymentId(newId);
    setOpen({ kind: "payment", draft, newId });
  };
  const [firstToSettle] = standing.toSettle;

  const costRow = (cost: SplitCostDto): DataListItem => {
    const part = cost.parts.find((p) => p.personId === group.you);
    return {
      id: cost.id,
      label: (
        <button
          data-focus-managed=""
          className={cx(rowButton(), dataListRowLink())}
          type="button"
          onClick={() => setOpen({ kind: "cost", id: cost.id, form: cost.updatedAt, opened: cost })}
        >
          {cost.what}
        </button>
      ),
      secondary: [
        formatDate(cost.date),
        paidByLine(name(cost.paidBy), cost.paidBy === group.you),
        ...(cost.original
          ? [originalLine(moneyIn(cost.original.currency)(cost.original.amount))]
          : []),
      ].join(", "),
      value: cost.amount,
      valueProps: { currency: group.currency, fractionDigits: 2 },
      valueSecondary: part ? yourPartLine(money(part.amount)) : NOT_IN_IT,
    };
  };

  const personRow = (person: SplitPersonDto): DataListItem => {
    const you = person.id === group.you;
    const stands = standing.balances.find((b) => b.personId === person.id)?.balance ?? 0;
    const words = you ? { owed: BALANCE_WORDS.youOwed, owes: BALANCE_WORDS.youOwe } : BALANCE_WORDS;
    const canEdit = you || (!person.hasFlump && person.name !== null);
    return {
      id: person.id,
      label: you ? COPY.you : nameOf(person),
      secondary: person.hasLeft ? COPY.left : undefined,
      valueDisplay: (
        <span className={rowEnd()}>
          {stands === 0 ? (
            COPY.settled
          ) : (
            <span>
              {stands > 0 ? words.owed : words.owes}{" "}
              <Money currency={group.currency} fractionDigits={2} value={Math.abs(stands)} />
            </span>
          )}
          {person.canEndAccess ? (
            <Button
              aria-label={endAccessLabel(nameOf(person))}
              flush="end"
              size="sm"
              variant="ghost"
              onClick={() => setOpen({ kind: "end-access", id: person.id, form: person.updatedAt })}
            >
              {COPY.endAccess}
            </Button>
          ) : null}
          {canEdit ? (
            <IconButton
              flush="end"
              label={editPersonLabel(nameOf(person))}
              size="sm"
              variant="ghost"
              onClick={() => setOpen({ kind: "person", id: person.id, form: person.updatedAt })}
            >
              <Icon icon={Pencil} size="sm" />
            </IconButton>
          ) : null}
        </span>
      ),
    };
  };

  const paymentRow = (payment: SplitPaymentDto): DataListItem => {
    const line = paidLine(name(payment.from), name(payment.to), youIn(payment));
    return {
      id: payment.id,
      label: line,
      secondary: formatDate(payment.date),
      valueDisplay: (
        <span className={rowEnd()}>
          <Money currency={group.currency} fractionDigits={2} value={payment.amount} />
          <IconButton
            label={deletePaymentLabel(line)}
            size="sm"
            variant="dangerSubtle"
            onClick={() => setOpen({ kind: "delete-payment", id: payment.id })}
          >
            <Icon icon={Trash2} size="sm" />
          </IconButton>
        </span>
      ),
    };
  };

  const activityRow = (line: SplitActivityDto): DataListItem => ({
    id: line.id,
    label: activityLine({
      kind: line.kind,
      by: nameOrYou(line.by),
      person: nameOrYou(line.personId),
      what: line.what ?? "",
      money: money(line.amount ?? 0),
      changed: line.changed,
    }),
    secondary: formatDate(getUkCalendarDate(new Date(line.at))),
    valueDisplay:
      line.canRestore && line.costId !== null ? (
        <Button
          aria-label={putBackLabel(line.what ?? "")}
          pending={state.saving}
          size="sm"
          type="button"
          variant="outline"
          onClick={() => send({ intent: "restore-cost", id: line.costId ?? "" })}
        >
          {COPY.putBack}
        </Button>
      ) : (
        ""
      ),
  });

  const heroLabel = balance > 0 ? COPY.youAreOwed : COPY.youOwe;

  return (
    <PageBody>
      <BackLink to={SPLIT_COSTS_ROUTE}>{SPLIT_COSTS_PAGE.back}</BackLink>
      <PageHeader
        actions={
          <div className={headerActions()}>
            <Button size="sm" variant="outline" onClick={() => setOpen({ kind: "share" })}>
              {COPY.share}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOpen({ kind: "group", form: group.updatedAt })}
            >
              {COPY.editGroup}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen({ kind: "leave" })}>
              {COPY.leaveGroup}
            </Button>
          </div>
        }
        pageActions={[addCost]}
        title={group.name}
      />
      {error && open === null ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      <HeroFigure
        id="split-your-balance"
        label={balance === 0 ? COPY.balance : heroLabel}
        subline={yourCostLine(money(yourCost))}
        value={Math.abs(balance)}
        valueFormat={{ currency: group.currency, fractionDigits: 2 }}
      />
      {group.costs.length > 0 || group.payments.length > 0 ? (
        <PageSection
          action={
            others.length > 0 ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  startPayment({
                    from: firstToSettle?.from ?? group.you,
                    to: firstToSettle?.to ?? others[0]?.id ?? "",
                    amount: null,
                  })
                }
              >
                {COPY.recordPayment}
              </Button>
            ) : undefined
          }
          description={standing.toSettle.length > 0 ? COPY.settleDescription : COPY.allSettledLine}
          domain="pay"
          icon={HandCoins}
          id="split-settle"
          title={standing.toSettle.length > 0 ? COPY.settleTitle : COPY.allSettled}
        >
          {standing.toSettle.length > 0 ? (
            <Card grain="standard">
              <DataList
                centred
                items={standing.toSettle.map((pay) => ({
                  id: `${pay.from}-${pay.to}`,
                  label: paysLine(name(pay.from), name(pay.to), youIn(pay)),
                  valueDisplay: (
                    <span className={rowEnd()}>
                      <Money currency={group.currency} fractionDigits={2} value={pay.amount} />
                      <Button
                        aria-label={markPaidLabel(
                          paysLine(name(pay.from), name(pay.to), youIn(pay)),
                        )}
                        size="sm"
                        variant="outline"
                        onClick={() => startPayment(pay)}
                      >
                        {COPY.markPaid}
                      </Button>
                    </span>
                  ),
                }))}
                label={COPY.settleTitle}
                noun={{ one: "payment", other: "payments" }}
              />
            </Card>
          ) : null}
        </PageSection>
      ) : null}
      <PageSection
        description={group.costs.length > 0 ? groupTotalLine(money(standing.total)) : undefined}
        domain="pay"
        icon={Receipt}
        id="split-costs"
        pageActions={[addCost]}
        title={COPY.costsTitle}
      >
        {group.costs.length > 0 ? (
          <Card grain="standard" padding="none">
            <DataList
              interactive
              items={group.costs.map(costRow)}
              label={COPY.costsTitle}
              noun={{ one: "cost", other: "costs" }}
            />
          </Card>
        ) : (
          <EmptyState
            description={COPY.noCostsDescription}
            headingLevel="h3"
            size="sm"
            title={COPY.noCostsTitle}
          />
        )}
      </PageSection>
      <PageSection
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() => setOpen({ kind: "person", id: "new", form: "new" })}
          >
            {COPY.addPerson}
          </Button>
        }
        domain="pay"
        icon={Users}
        id="split-people"
        title={COPY.peopleTitle}
      >
        <Card grain="standard">
          <DataList
            centred
            items={group.people.map(personRow)}
            label={COPY.peopleTitle}
            noun={{ one: "person", other: "people" }}
          />
        </Card>
      </PageSection>
      {group.payments.length > 0 ? (
        <CollapsibleSection
          domain="pay"
          icon={HandCoins}
          id="split-payments"
          persistKey="split-costs.payments"
          title={COPY.paymentsTitle}
        >
          <Card grain="standard">
            <DataList
              centred
              items={group.payments.map(paymentRow)}
              label={COPY.paymentsTitle}
              noun={{ one: "payment", other: "payments" }}
            />
          </Card>
        </CollapsibleSection>
      ) : null}
      {activity.length > 0 ? (
        <CollapsibleSection
          domain="pay"
          icon={History}
          id="split-activity"
          persistKey="split-costs.activity"
          title={COPY.activityTitle}
        >
          <Card grain="standard">
            <DataList
              items={activity.map(activityRow)}
              label={COPY.activityTitle}
              noun={{ one: "change", other: "changes" }}
            />
          </Card>
        </CollapsibleSection>
      ) : null}

      <CostDialog
        cost={open?.kind === "cost" ? (open.kept ?? openCost ?? "new") : null}
        formKey={open?.kind === "cost" ? open.form : ""}
        group={group}
        state={stateIn}
        today={today}
        onCancel={close}
        onDelete={() => openCost && setOpen({ kind: "delete-cost", id: openCost.id })}
        idFor={(typed) => addIdFor(adds, open, typed, group.costs)}
        onSave={(typed, another) => {
          const { id, ...cost } = typed;
          const saved = openCost ?? group.costs.find((c) => c.id === id);
          if (!saved) {
            send({ intent: "add-cost", payload: typed }, another, typed);
          } else if (openCost && open?.kind === "cost") {
            send({ intent: "update-cost", id, payload: cost, version: open.form }, another, typed);
          } else if (saved.updatedAt === saved.createdAt) {
            // An add whose answer was lost, and nobody has touched it since: this corrects it.
            send({ intent: "update-cost", id, payload: cost, version: saved.updatedAt }, another);
          } else {
            startFromSaved({ kind: "cost", id, form: saved.updatedAt, opened: saved });
          }
        }}
      />
      <PaymentDialog
        currency={group.currency}
        draft={open?.kind === "payment" ? open.draft : null}
        people={group.people}
        state={stateIn}
        today={today}
        onCancel={close}
        onSave={(payment) =>
          open?.kind === "payment" &&
          send({ intent: "add-payment", payload: { id: open.newId, ...payment } })
        }
      />
      <PersonDialog
        canRemove={openPerson !== undefined && !openPerson.hasFlump && !inUse.has(openPerson.id)}
        formKey={open?.kind === "person" ? open.form : ""}
        isYou={openPerson?.id === group.you}
        person={open?.kind === "person" ? (openPerson ?? "new") : null}
        state={stateIn}
        onAdd={({ id, name: typed }) => {
          const saved = byId.get(id);
          if (!saved) {
            addedAs.current.add(`${id} ${typed}`);
            send({ intent: "add-person", payload: { id, name: typed } });
          } else if (addedAs.current.has(`${id} ${saved.name}`) && !saved.hasLeft) {
            // Still as this form sent it, so what is typed now is a correction to it.
            const { updatedAt } = saved;
            addedAs.current.add(`${id} ${typed}`);
            send({ intent: "update-person", id, payload: { name: typed }, version: updatedAt });
          } else {
            startFromSaved({ kind: "person", id, form: saved.updatedAt });
          }
        }}
        onCancel={close}
        onRemove={() => openPerson && setOpen({ kind: "remove-person", id: openPerson.id })}
        onSave={(payload) =>
          open?.kind === "person" &&
          send({ intent: "update-person", id: open.id, payload, version: open.form })
        }
      />
      <EditGroupDialog
        canChangeCurrency={canChangeCurrency}
        currency={group.currency}
        formKey={open?.kind === "group" ? open.form : ""}
        name={group.name}
        open={open?.kind === "group"}
        state={stateIn}
        onCancel={close}
        onSave={(payload) =>
          open?.kind === "group" && send({ intent: "update-group", payload, version: open.form })
        }
      />
      <ConfirmDialog
        confirmLabel={leavingDeletes ? SPLIT_CONFIRM.deleteGroup : SPLIT_CONFIRM.leave}
        description={
          leavingDeletes ? SPLIT_CONFIRM.deleteDescription : SPLIT_CONFIRM.leaveDescription
        }
        error={error}
        id="split-leave"
        open={open?.kind === "leave"}
        pending={state.saving}
        scope="bulk"
        title={leavingDeletes ? deleteTitle(group.name) : leaveGroupTitle(group.name)}
        tone={leavingDeletes ? "danger" : "default"}
        onConfirm={() => send({ intent: "leave-group", payload: { deletesGroup: leavingDeletes } })}
        onOpenChange={(next) => !next && close()}
      />
      <ShareDialog
        group={group.name}
        open={open?.kind === "share"}
        state={stateIn}
        token={linkToken}
        onClose={close}
        onMake={() => send({ intent: "turn-on-link" })}
        onTurnOff={() => setOpen({ kind: "turn-off-link" })}
      />
      <ConfirmDialog
        confirmLabel={SPLIT_SHARE.turnOff}
        description={SPLIT_SHARE.turnOffDescription}
        error={error}
        id="split-turn-off-link"
        open={open?.kind === "turn-off-link"}
        pending={state.saving}
        scope="single"
        title={SPLIT_SHARE.turnOffTitle}
        tone="danger"
        onConfirm={() => send({ intent: "turn-off-link" })}
        onOpenChange={(next) => !next && close()}
      />
      <ConfirmDialog
        confirmLabel={SPLIT_END_ACCESS.confirm}
        description={SPLIT_END_ACCESS.description}
        error={error}
        id="split-end-access"
        open={open?.kind === "end-access"}
        pending={state.saving}
        scope="single"
        title={endAccessTitle(nameOf(openPerson))}
        tone="danger"
        onConfirm={() =>
          openPerson &&
          send({ intent: "end-access", id: openPerson.id, version: openPerson.updatedAt })
        }
        onOpenChange={(next) => !next && close()}
      />
      <ConfirmDialog
        confirmLabel={SPLIT_CONFIRM.deleteCost}
        description={SPLIT_CONFIRM.deleteCostDescription}
        error={error}
        id="split-delete-cost"
        open={open?.kind === "delete-cost"}
        pending={state.saving}
        scope="single"
        title={deleteTitle(openCost?.what ?? "")}
        tone="danger"
        onConfirm={() => openCost && send({ intent: "delete-cost", id: openCost.id })}
        onOpenChange={(next) => !next && close()}
      />
      <ConfirmDialog
        confirmLabel={SPLIT_CONFIRM.removePerson}
        description={SPLIT_CONFIRM.removePersonDescription}
        error={error}
        id="split-remove-person"
        open={open?.kind === "remove-person"}
        pending={state.saving}
        scope="single"
        title={removePersonTitle(nameOf(openPerson))}
        tone="danger"
        onConfirm={() => openPerson && send({ intent: "remove-person", id: openPerson.id })}
        onOpenChange={(next) => !next && close()}
      />
      <ConfirmDialog
        confirmLabel={SPLIT_CONFIRM.deletePayment}
        description={SPLIT_CONFIRM.deletePaymentDescription}
        error={error}
        id="split-delete-payment"
        open={open?.kind === "delete-payment"}
        pending={state.saving}
        scope="single"
        title={deletePaymentTitle(money(openPayment?.amount ?? 0))}
        tone="danger"
        onConfirm={() => openPayment && send({ intent: "delete-payment", id: openPayment.id })}
        onOpenChange={(next) => !next && close()}
      />
    </PageBody>
  );
};

import type { BusinessCostDto, BusinessOverviewResponse } from "@flump/api-contract";
import {
  BUSINESS_AMOUNT_WORD,
  BUSINESS_CONFIRM,
  BUSINESS_PAGE as COPY,
  businessCostLine,
  businessMonthLine,
  deleteBusinessCostTitle,
} from "@flump/copy/business";
import { businessCostTotals, groupBusinessCosts } from "@flump/finance-engine/business-costs";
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
import { useState } from "react";
import type { FC } from "react";
import type { SaveState } from "~/hooks/useIntentSave";
import type { BusinessSave } from "../../business";
import { BusinessCostDialog } from "../BusinessCostDialog/BusinessCostDialog";
import { BusinessNameDialog } from "../BusinessNameDialog/BusinessNameDialog";
import { rowButton, rowLine } from "./BusinessView.styles";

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
  | { kind: "delete-cost"; cost: BusinessCostDto };

/** The last one there was, so a dialog keeps its words while it fades out. */
function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) {
    setLast(value);
  }
  return value ?? last;
}

const NOUN = { one: "cost", other: "costs" };

/** `/app/business`: what the company pays for, and what that comes to in a year and a month. */
export const BusinessView: FC<BusinessViewProps> = ({
  business,
  costs,
  today,
  currency,
  state,
  save,
}) => {
  const [open, setOpen] = useState<Open | null>(null);
  const nameForm = useLast(open?.kind === "name" ? open : null);
  const costForm = useLast(open?.kind === "cost" || open?.kind === "new-cost" ? open : null);
  const deleting = useLast(open?.kind === "delete-cost" ? open : null);
  // Which form (null for the page itself) sent the last save: only that one closes when it lands,
  // or shows why it was refused. Each opening is a new object, so an older one never matches.
  const [sentFrom, setSentFrom] = useState<Open | null | undefined>(undefined);
  const [landed, setLanded] = useState(state.count);
  // The key the next new cost is sent with. It is kept, even from one form to the next, until an
  // answer says what became of it, so a cost whose answer was lost is never added twice.
  const [addKey, setAddKey] = useState(() => crypto.randomUUID());
  const [adding, setAdding] = useState(false);
  const [answers, setAnswers] = useState(state.answers);

  const openCost = open !== null && "cost" in open ? open.cost : undefined;
  const latestCost = costs.find((c) => c.id === openCost?.id);
  const latest = open?.kind === "name" ? business : latestCost;

  const moveOn = (again: Open) => {
    setOpen(again);
    setSentFrom(again);
  };
  if (answers !== state.answers) {
    setAnswers(state.answers);
    setAdding(false);
    if (adding && (landed !== state.count || state.keyUsed)) {
      setAddKey(crypto.randomUUID());
    }
  }
  if (landed !== state.count) {
    setLanded(state.count);
    setSentFrom(undefined);
    if (open !== null && sentFrom === open) {
      setOpen(null);
    }
  } else if (openCost && !latestCost) {
    // Deleted on another device. A refused edit is then said on the page. A delete did its job.
    setOpen(null);
    setSentFrom(sentFrom === open && open?.kind === "cost" ? null : undefined);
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
    setAdding(request.intent === "add-cost");
    save(request);
  };
  const error = sentFrom === open ? state.error : null;
  const stateIn: SaveState = { ...state, error };

  const money = (amount: number, other = currency) =>
    formatCurrency(amount, other, { fractionDigits: 2 });
  const totals = businessCostTotals(costs);
  const groups = groupBusinessCosts(costs, today);
  const nameIt = () =>
    setOpen({
      kind: "name",
      form: crypto.randomUUID(),
      name: business?.name ?? null,
      version: business?.updatedAt,
    });
  const addCost: PageAction = {
    id: "business-add-cost",
    label: COPY.addCost,
    icon: Plus,
    onSelect: () => setOpen({ kind: "new-cost", form: crypto.randomUUID() }),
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
          onClick={() =>
            setOpen({ kind: "cost", form: crypto.randomUUID(), cost, version: cost.updatedAt })
          }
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
        pageActions={business ? [addCost] : undefined}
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
      <BusinessCostDialog
        cost={costForm?.kind === "cost" ? costForm.cost : "new"}
        currency={currency}
        formKey={costForm?.form ?? ""}
        open={open?.kind === "cost" || open?.kind === "new-cost"}
        state={stateIn}
        onCancel={close}
        onDelete={() => latestCost && setOpen({ kind: "delete-cost", cost: latestCost })}
        onSave={(payload) => {
          if (open?.kind === "cost") {
            send({ intent: "update-cost", id: open.cost.id, payload, version: open.version });
          } else if (open?.kind === "new-cost") {
            send({ intent: "add-cost", id: addKey, payload });
          }
        }}
      />
      <ConfirmDialog
        confirmLabel={BUSINESS_CONFIRM.delete}
        description={BUSINESS_CONFIRM.deleteDescription}
        error={error}
        id="business-delete-cost"
        open={open?.kind === "delete-cost"}
        pending={state.saving}
        scope="single"
        title={deleteBusinessCostTitle(deleting?.cost.name ?? "")}
        tone="danger"
        onConfirm={() => openCost && send({ intent: "delete-cost", id: openCost.id })}
        onOpenChange={(next) => !next && close()}
      />
    </PageBody>
  );
};

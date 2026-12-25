import { GOAL_ORDER_LIMIT } from "@flump/api-contract";
import {
  assumedRateText,
  eachMonthText,
  goalOrderBlockLink,
  goalOrderBlockText,
  goalOrderLines,
  goalOrderMoved,
  GOALS_IN_ORDER,
  goalsWithoutAmountText,
  moveLabel,
  paidNowText,
} from "@flump/copy/goalsInOrder";
import {
  compareGoalOrders,
  currentGoalOrder,
  goalOrderToKeep,
  moveInGoalOrder,
  sameGoalOrder,
  selectGoalsInOrder,
} from "@flump/finance-engine";
import type {
  GoalOrderChange,
  GoalOrderEntry,
  GoalOrderFacts,
  GoalOrderMove,
  GoalOrderRow,
} from "@flump/finance-engine";
import {
  Button,
  ButtonLink,
  CollapsibleDrawer,
  Heading,
  Icon,
  IconButton,
  InlineAlert,
  LiveRegion,
} from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { FC, ReactNode } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import type { GoalOrderSaves } from "../../useGoalOrder";
import { goalOrderPlanner } from "./GoalOrderPlanner.styles";

const SAVINGS_PATH = "/app/savings#savings-goals";
const DEBT_PATH = "/app/debt";
const BUDGET_PATH = "/app/budget";

export interface GoalOrderPlannerProps {
  facts: GoalOrderFacts;
  order: GoalOrderSaves;
}

type Change = (item: GoalOrderRow["item"], move: GoalOrderMove) => void;

const controlId = ({ kind, id }: GoalOrderEntry, move: GoalOrderMove): string =>
  `goal-order-${kind}-${id}-${move}`;

interface RowProps {
  row: GoalOrderRow;
  change: GoalOrderChange | null;
  place: number | null;
  actions: ReactNode;
}

const Row: FC<RowProps> = ({ row, change, place, actions }) => {
  const slots = goalOrderPlanner();
  return (
    <li className={slots.row}>
      {place === null ? null : (
        <span aria-hidden="true" className={slots.place}>
          {place}
        </span>
      )}
      <div className={slots.about}>
        <p className={slots.name}>{row.item.name}</p>
        <p className={slots.text}>{paidNowText(row.item.paidNow)}</p>
        <dl className={slots.months}>
          {goalOrderLines(row, change).map((line, index) => (
            <div key={line.label}>
              <dt className={slots.term}>{line.label}</dt>
              <dd className={cx(slots.figure, index === 0 && slots.first)}>
                {line.value}
                {line.change ? <span className={slots.change}>{line.change}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={slots.actions}>{actions}</div>
    </li>
  );
};

const PlacedActions: FC<{
  item: GoalOrderRow["item"];
  first: boolean;
  last: boolean;
  onChange: Change;
}> = ({ item, first, last, onChange }) => {
  const slots = goalOrderPlanner();
  return (
    <>
      <IconButton
        aria-disabled={first}
        className={slots.move}
        id={controlId(item, "up")}
        label={moveLabel(item.name, "up")}
        onClick={() => (first ? undefined : onChange(item, "up"))}
      >
        <Icon icon={ChevronUp} size="sm" />
      </IconButton>
      <IconButton
        aria-disabled={last}
        className={slots.move}
        id={controlId(item, "down")}
        label={moveLabel(item.name, "down")}
        onClick={() => (last ? undefined : onChange(item, "down"))}
      >
        <Icon icon={ChevronDown} size="sm" />
      </IconButton>
      <Button
        aria-label={`${GOALS_IN_ORDER.takeOut}: ${item.name}`}
        id={controlId(item, "take-out")}
        onClick={() => onChange(item, "take-out")}
        size="sm"
        variant="ghost"
      >
        {GOALS_IN_ORDER.takeOut}
      </Button>
    </>
  );
};

const Nothing: FC<{ withoutAmount: string }> = ({ withoutAmount }) => {
  const slots = goalOrderPlanner();
  return (
    <>
      <p className={slots.name}>{GOALS_IN_ORDER.noneTitle}</p>
      <p className={slots.text}>{withoutAmount || GOALS_IN_ORDER.none}</p>
      <div className={slots.buttons}>
        <ButtonLink asChild size="sm" variant="outline">
          <Link to={SAVINGS_PATH}>{GOALS_IN_ORDER.toSavings}</Link>
        </ButtonLink>
        <ButtonLink asChild size="sm" variant="outline">
          <Link to={DEBT_PATH}>{GOALS_IN_ORDER.toDebt}</Link>
        </ButtonLink>
      </div>
    </>
  );
};

export const GoalOrderPlanner: FC<GoalOrderPlannerProps> = ({ facts, order }) => {
  const slots = goalOrderPlanner();
  const [tried, setTried] = useState<Array<GoalOrderEntry> | null>(null);
  const [said, setSaid] = useState("");
  const saved = currentGoalOrder(facts.items, order.saved);
  const shown = tried ? currentGoalOrder(facts.items, tried) : saved;
  const changed = !sameGoalOrder(shown, saved);
  const view = selectGoalsInOrder(facts, shown);
  const changes = changed ? compareGoalOrders(facts, saved, shown) : [];
  const withoutAmount = goalsWithoutAmountText(facts);

  if (facts.items.length === 0) {
    return <Nothing withoutAmount={withoutAmount} />;
  }

  const move: Change = (item, how) => {
    const next = moveInGoalOrder(shown, item, how);
    order.clearProblem();
    flushSync(() => {
      setTried(next);
      setSaid(goalOrderMoved(item, how, next));
    });
    const focusOn = { up: "up", down: "down", add: "take-out", "take-out": "add" } as const;
    document.getElementById(controlId(item, focusOn[how]))?.focus();
  };
  const finish = (message: string) => {
    flushSync(() => {
      setTried((now) => (now === tried ? null : now));
      setSaid(message);
    });
    document.getElementById("goal-order-heading")?.focus();
  };
  const keep = async () => {
    const next = goalOrderToKeep({ ...facts, saved: order.saved, shown }, GOAL_ORDER_LIMIT);
    if (!order.saving && (await order.keep(next))) {
      finish(GOALS_IN_ORDER.kept);
    }
  };
  const full = shown.length >= GOAL_ORDER_LIMIT;
  const assumed = assumedRateText([...view.order, ...view.notInOrder]);

  return (
    <>
      {view.blocked ? (
        <InlineAlert
          action={
            <Button asChild size="sm" variant="outline">
              <Link to={BUDGET_PATH}>{goalOrderBlockLink(view.blocked)}</Link>
            </Button>
          }
          tone="neutral"
        >
          {goalOrderBlockText(view.blocked)}
        </InlineAlert>
      ) : (
        <p className={slots.each}>{eachMonthText(view.eachMonth)}</p>
      )}
      <Heading as="h3" id="goal-order-heading" size="xs" tabIndex={-1}>
        {changed ? GOALS_IN_ORDER.thisOrder : GOALS_IN_ORDER.yourOrder}
      </Heading>
      {view.order.length > 0 ? (
        <ol aria-labelledby="goal-order-heading" className={slots.rows}>
          {view.order.map((row, index) => (
            <Row
              actions={
                <PlacedActions
                  first={index === 0}
                  item={row.item}
                  last={index === view.order.length - 1}
                  onChange={move}
                />
              }
              change={changes[index] ?? null}
              key={controlId(row.item, "add")}
              place={index + 1}
              row={row}
            />
          ))}
        </ol>
      ) : (
        <p className={slots.text}>{GOALS_IN_ORDER.empty}</p>
      )}
      {changed ? (
        <div className={slots.buttons}>
          <Button aria-disabled={order.saving} onClick={() => void keep()} size="sm">
            {order.saving ? GOALS_IN_ORDER.keeping : GOALS_IN_ORDER.keep}
          </Button>
          {saved.length > 0 ? (
            <Button
              onClick={() => {
                order.clearProblem();
                finish(GOALS_IN_ORDER.yourOrder);
              }}
              size="sm"
              variant="outline"
            >
              {GOALS_IN_ORDER.back}
            </Button>
          ) : null}
          <p className={slots.text}>{GOALS_IN_ORDER.notKept}</p>
        </div>
      ) : null}
      {order.problem === "plus" ? <PlusPrompt kind="goalOrder" refused /> : null}
      {order.problem === "failed" ? (
        <InlineAlert tone="danger">{GOALS_IN_ORDER.saveFailed}</InlineAlert>
      ) : null}
      {view.notInOrder.length > 0 ? (
        <>
          <Heading as="h3" id="goal-order-others" size="xs">
            {GOALS_IN_ORDER.others}
          </Heading>
          {full ? <p className={slots.text}>{GOALS_IN_ORDER.full}</p> : null}
          <ul aria-labelledby="goal-order-others" className={slots.rows}>
            {view.notInOrder.map((row) => (
              <Row
                actions={
                  full ? null : (
                    <Button
                      aria-label={`${GOALS_IN_ORDER.add}: ${row.item.name}`}
                      id={controlId(row.item, "add")}
                      onClick={() => move(row.item, "add")}
                      size="sm"
                      variant="outline"
                    >
                      {GOALS_IN_ORDER.add}
                    </Button>
                  )
                }
                change={null}
                key={controlId(row.item, "add")}
                place={null}
                row={row}
              />
            ))}
          </ul>
        </>
      ) : null}
      {withoutAmount ? <p className={slots.text}>{withoutAmount}</p> : null}
      {assumed ? <p className={slots.text}>{assumed}</p> : null}
      <CollapsibleDrawer title={GOALS_IN_ORDER.howTitle} variant="quiet">
        <ul className={slots.how}>
          {GOALS_IN_ORDER.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </CollapsibleDrawer>
      <p className={slots.text}>{GOALS_IN_ORDER.guidance}</p>
      <LiveRegion announceInitial message={said} visuallyHidden />
    </>
  );
};

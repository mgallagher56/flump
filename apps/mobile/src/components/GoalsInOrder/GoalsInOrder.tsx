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
import { GOALS_IN_ORDER_SECTION } from "@flump/copy/goalsInOrderSection";
import { GOAL_ORDER_PLUS_NOTE, PLUS_PROMPT_LINK } from "@flump/copy/plan";
import { GOALS } from "@flump/copy/savingsGoals";
import { SAVE } from "@flump/copy/settings";
import {
  compareGoalOrders,
  currentGoalOrder,
  goalOrderToKeep,
  moveInGoalOrder,
  sameGoalOrder,
  selectGoalsInOrder,
} from "@flump/finance-engine/goals-in-order";
import type {
  GoalOrderChange,
  GoalOrderEntry,
  GoalOrderFacts,
  GoalOrderMove,
  GoalOrderRow,
} from "@flump/finance-engine/goals-in-order";
import { useMemo, useRef, useState } from "react";
import type { ComponentRef, ReactNode } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import type { GoalOrderSaves } from "../../features/budget/useGoalOrder";
import { useShowAnswerInPage } from "../../navigation/showInPage";
import { useFocusAfterDraw } from "../../navigation/useFocusAfterDraw";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { Icon } from "../Icon/Icon";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Pressable } from "../Pressable/Pressable";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Skeleton } from "../Skeleton/Skeleton";
import { Text } from "../Text/Text";
import { createStyles } from "./GoalsInOrder.styles";

export interface GoalsInOrderProps {
  goals:
    | { status: "ready"; facts: GoalOrderFacts }
    | { status: "loading" }
    | { status: "offline" }
    | { status: "error"; retry: () => void };
  order: GoalOrderSaves;
  offline: boolean;
  onOpenBudget: () => void;
  onOpenSavings: () => void;
  onOpenDebt: () => void;
  onOpenPlus: () => void;
}

type Item = GoalOrderRow["item"];

const PROBLEM = {
  plus: GOAL_ORDER_PLUS_NOTE,
  conflict: SAVE.conflict,
  failed: GOALS_IN_ORDER.saveFailed,
} as const;

const MOVES = [
  { move: "up", icon: "chevron-up" },
  { move: "down", icon: "chevron-down" },
] as const;

const rowId = ({ kind, id }: GoalOrderEntry) => `goal-order-${kind}-${id}`;

interface RowProps {
  row: GoalOrderRow;
  change: GoalOrderChange | null;
  place: number | null;
  children: ReactNode;
}

function Row({ row, change, place, children }: RowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const hidden = useAmountsHidden();
  return (
    <View style={styles.row} testID={rowId(row.item)}>
      <Text textStyle="label.md">
        {place === null ? row.item.name : `${place}. ${row.item.name}`}
      </Text>
      {hidden ? null : (
        <Text textStyle="body.sm" color="secondary" tabular>
          {paidNowText(row.item.paidNow)}
        </Text>
      )}
      {goalOrderLines(row, change).map((line) => (
        <View
          key={line.label}
          accessible
          accessibilityLabel={[line.label, line.value, line.change].filter(Boolean).join(", ")}
        >
          <Text textStyle="body.sm" color="secondary">
            {line.label}
          </Text>
          <Text tabular>{line.value}</Text>
          {line.change ? <Text textStyle="body.sm">{line.change}</Text> : null}
        </View>
      ))}
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

function PlacedActions({
  item,
  place,
  count,
  onChange,
}: {
  item: Item;
  place: number;
  count: number;
  onChange: (item: Item, move: GoalOrderMove) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <>
      {MOVES.map(({ move, icon }) => {
        const inert = move === "up" ? place === 1 : place === count;
        return (
          <Pressable
            key={move}
            accessibilityLabel={moveLabel(item.name, move)}
            disabled={inert}
            android_ripple={{ color: theme.colors["surface.subtle"] }}
            style={({ pressed }) => [
              styles.move,
              inert ? styles.inert : null,
              pressedStyle(pressed, Platform.OS),
            ]}
            testID={`${rowId(item)}-${move}`}
            onPress={() => onChange(item, move)}
          >
            <Icon name={icon} size="md" color="primary" />
          </Pressable>
        );
      })}
      <Button
        label={GOALS_IN_ORDER.takeOut}
        accessibilityLabel={`${GOALS_IN_ORDER.takeOut}: ${item.name}`}
        variant="ghost"
        size="sm"
        testID={`${rowId(item)}-take-out`}
        onPress={() => onChange(item, "take-out")}
      />
    </>
  );
}

function Order({
  facts,
  order,
  offline,
  onOpenBudget,
  onOpenSavings,
  onOpenDebt,
  onOpenPlus,
}: { facts: GoalOrderFacts } & Omit<GoalsInOrderProps, "goals">) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const hidden = useAmountsHidden();
  const heading = useFocusAfterDraw<ComponentRef<typeof View>>();
  const problem = useFocusAfterDraw<ComponentRef<typeof View>>({ alreadyShown: true });
  const note = useShowAnswerInPage(order.problem);
  const [said, setSaid] = useState("");
  const [tried, setTried] = useState<Array<GoalOrderEntry> | null>(null);
  const newest = useRef(tried);
  const saved = currentGoalOrder(facts.items, order.saved);
  const shown = tried ? currentGoalOrder(facts.items, tried) : saved;
  const changed = !sameGoalOrder(shown, saved);
  const view = selectGoalsInOrder(facts, shown);
  const changes = changed ? compareGoalOrders(facts, saved, shown) : [];
  const title = changed ? GOALS_IN_ORDER.thisOrder : GOALS_IN_ORDER.yourOrder;
  const withoutAmount = goalsWithoutAmountText(facts);

  if (facts.items.length === 0) {
    return (
      <>
        <Text textStyle="label.md">{GOALS_IN_ORDER.noneTitle}</Text>
        <Text color="secondary">{withoutAmount || GOALS_IN_ORDER.none}</Text>
        <View style={styles.actions}>
          <Button
            label={GOALS_IN_ORDER.toSavings}
            variant="outline"
            size="sm"
            testID="goals-in-order-to-savings"
            onPress={onOpenSavings}
          />
          <Button
            label={GOALS_IN_ORDER.toDebt}
            variant="outline"
            size="sm"
            testID="goals-in-order-to-debt"
            onPress={onOpenDebt}
          />
        </View>
      </>
    );
  }

  const change = (item: Item, move: GoalOrderMove) => {
    const next = moveInGoalOrder(shown, item, move);
    order.clearProblem();
    newest.current = next;
    setTried(next);
    const message = goalOrderMoved(item, move, next);
    if (move === "add" || move === "take-out") {
      setSaid(message);
      heading.focusTarget();
    } else {
      setSaid("");
      heading.stayPut();
      AccessibilityInfo.announceForAccessibility(message);
    }
  };
  const showSaved = (message = "") => {
    newest.current = null;
    setTried(null);
    setSaid(message);
    heading.focusTarget();
  };
  const keep = async () => {
    const next = goalOrderToKeep({ ...facts, saved: order.saved, shown }, GOAL_ORDER_LIMIT);
    if (!(await order.keep(next))) {
      problem.focusTarget();
    } else if (newest.current === tried) {
      showSaved(GOALS_IN_ORDER.kept);
    } else {
      AccessibilityInfo.announceForAccessibility(GOALS_IN_ORDER.kept);
    }
  };
  const full = shown.length >= GOAL_ORDER_LIMIT;
  const assumed = assumedRateText([...view.order, ...view.notInOrder]);

  return (
    <>
      {view.blocked ? (
        <>
          <Text color="secondary">{goalOrderBlockText(view.blocked)}</Text>
          <Button
            label={goalOrderBlockLink(view.blocked)}
            variant="outline"
            size="sm"
            testID="goals-in-order-to-budget"
            onPress={onOpenBudget}
          />
        </>
      ) : hidden ? null : (
        <Text tabular>{eachMonthText(view.eachMonth)}</Text>
      )}
      <View
        ref={heading.target}
        accessible
        accessibilityRole="header"
        accessibilityLabel={said ? `${said} ${title}` : title}
        testID="goals-in-order-heading"
      >
        <Text textStyle="label.md">{title}</Text>
      </View>
      {view.order.length === 0 ? <Text color="secondary">{GOALS_IN_ORDER.empty}</Text> : null}
      {view.order.map((row, index) => (
        <Row key={rowId(row.item)} row={row} change={changes[index] ?? null} place={index + 1}>
          <PlacedActions
            item={row.item}
            place={index + 1}
            count={view.order.length}
            onChange={change}
          />
        </Row>
      ))}
      {changed ? (
        <>
          <Text textStyle="body.sm" color="secondary">
            {offline ? GOALS_IN_ORDER.offline : GOALS_IN_ORDER.notKept}
          </Text>
          <View style={styles.actions}>
            {offline ? null : (
              <Button
                label={GOALS_IN_ORDER.keep}
                size="sm"
                pending={order.saving}
                testID="goals-in-order-keep"
                onPress={() => void keep()}
              />
            )}
            {saved.length > 0 ? (
              <Button
                label={GOALS_IN_ORDER.back}
                variant="outline"
                size="sm"
                testID="goals-in-order-back"
                onPress={() => {
                  order.clearProblem();
                  showSaved();
                }}
              />
            ) : null}
          </View>
        </>
      ) : null}
      {order.problem ? (
        <View ref={note} style={styles.stack} testID="goals-in-order-refusal">
          <InlineAlert
            ref={problem.target}
            announce={false}
            message={PROBLEM[order.problem]}
            tone={order.problem === "plus" ? "info" : "danger"}
            testID="goals-in-order-problem"
          />
          {order.problem === "plus" ? (
            <View style={styles.actions}>
              <Button
                label={PLUS_PROMPT_LINK}
                variant="outline"
                size="sm"
                accessibilityRole="link"
                testID="goals-in-order-plus-link"
                onPress={onOpenPlus}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {view.notInOrder.length > 0 ? (
        <>
          <Text textStyle="label.md" accessibilityRole="header">
            {GOALS_IN_ORDER.others}
          </Text>
          {full ? <Text color="secondary">{GOALS_IN_ORDER.full}</Text> : null}
          {view.notInOrder.map((row) => (
            <Row key={rowId(row.item)} row={row} change={null} place={null}>
              {full ? null : (
                <Button
                  label={GOALS_IN_ORDER.add}
                  accessibilityLabel={`${GOALS_IN_ORDER.add}: ${row.item.name}`}
                  variant="outline"
                  size="sm"
                  testID={`${rowId(row.item)}-add`}
                  onPress={() => change(row.item, "add")}
                />
              )}
            </Row>
          ))}
        </>
      ) : null}
      {withoutAmount ? (
        <Text textStyle="body.sm" color="secondary">
          {withoutAmount}
        </Text>
      ) : null}
      {assumed ? (
        <Text textStyle="body.sm" color="secondary">
          {assumed}
        </Text>
      ) : null}
      <CollapsibleDrawer
        label={GOALS_IN_ORDER.howTitle}
        openLabel={GOALS_IN_ORDER.howTitle}
        testID="goals-in-order-how"
      >
        <View style={styles.how}>
          {GOALS_IN_ORDER.how.map((line) => (
            <Text key={line} textStyle="body.sm" color="secondary">
              {line}
            </Text>
          ))}
        </View>
      </CollapsibleDrawer>
      <Text textStyle="body.sm" color="secondary">
        {GOALS_IN_ORDER.guidance}
      </Text>
    </>
  );
}

export function GoalsInOrder({ goals, ...rest }: GoalsInOrderProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID="goals-in-order">
      <SectionHeader
        title={GOALS_IN_ORDER_SECTION.title}
        description={`${GOALS_IN_ORDER_SECTION.estimate}. ${GOALS_IN_ORDER_SECTION.description}`}
        tile={{ name: "list-checks", tone: "rose" }}
      />
      <Card>
        <View style={styles.stack}>
          {goals.status === "ready" ? (
            <Order facts={goals.facts} {...rest} />
          ) : goals.status === "loading" ? (
            <Skeleton label={GOALS_IN_ORDER.loading} lines={5} testID="goals-in-order-loading" />
          ) : (
            <>
              <Text color="secondary">
                {goals.status === "offline" ? GOALS.offline : GOALS.loadError}
              </Text>
              {goals.status === "error" ? (
                <Button
                  label={GOALS.tryAgain}
                  variant="outline"
                  size="sm"
                  testID="goals-in-order-retry"
                  onPress={goals.retry}
                />
              ) : null}
            </>
          )}
        </View>
      </Card>
    </View>
  );
}
